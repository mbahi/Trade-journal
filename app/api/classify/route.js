// POST: given a logged trade's fields, fetches the Deriv candles leading
// up to its entry, runs classifyTrade against them, computes R (if the
// trade's closed), and inserts the row — classification happens
// server-side so the WebSocket fetch and pattern logic never ship to the
// client, and RLS (see supabase/schema.sql) still scopes the insert to
// the signed-in user.
import { NextResponse } from 'next/server';
import { createClient } from '../../../lib/supabaseServer.js';
import { classifyTrade } from '../../../lib/patterns/classifyTrade.js';
import { fetchCandlesByTf } from '../../../lib/deriv/fetchCandles.js';

function computeRMultiple(direction, entry, sl, exit) {
  const risk = Math.abs(entry - sl);
  if (!risk) return null;
  const moved = direction === 'bull' ? exit - entry : entry - exit;
  return moved / risk;
}

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });

  const body = await request.json();
  const { symbol, direction, entryPrice, entryTime, slPrice, exitPrice, exitTime, notes } = body;
  if (!symbol || !direction || entryPrice == null || !entryTime || slPrice == null) {
    return NextResponse.json({ error: 'symbol, direction, entryPrice, entryTime and slPrice are required' }, { status: 400 });
  }

  const entryEpoch = Math.floor(new Date(entryTime).getTime() / 1000);
  let tags = [], checked = [], skipped = ['D1', 'M10', 'H1/M15'];
  try {
    const candlesByTf = await fetchCandlesByTf(symbol, entryEpoch);
    const classification = classifyTrade({ direction, entryEpoch, candlesByTf });
    tags = classification.tags; checked = classification.checked; skipped = classification.skipped;
  } catch (e) {
    // A classification failure (e.g. unrecognized Deriv symbol, or a
    // non-Deriv instrument) shouldn't block logging the trade itself —
    // it just means every timeframe shows as skipped, which is visible
    // in the UI rather than silently wrong.
  }

  let result = 'open', rMultiple = null;
  if (exitPrice != null) {
    rMultiple = computeRMultiple(direction, entryPrice, slPrice, exitPrice);
    result = rMultiple > 0 ? 'win' : rMultiple < 0 ? 'loss' : 'breakeven';
  }

  const { data, error } = await supabase.from('trades').insert({
    user_id: user.id,
    symbol, direction,
    entry_price: entryPrice, entry_time: entryTime, sl_price: slPrice,
    exit_price: exitPrice ?? null, exit_time: exitTime ?? null,
    result, r_multiple: rMultiple,
    notes: notes ?? null,
    tags, classify_checked: checked, classify_skipped: skipped,
  }).select().single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ trade: data });
}
