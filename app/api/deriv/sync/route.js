// POST { accountId }: pulls recent closed Multiplier contracts for a
// connected Deriv account and upserts them as trades. Idempotent by
// design — re-running it re-fetches the same window of history and
// upserts on (user_id, deriv_contract_id), so it never duplicates a row,
// it only refreshes one (e.g. if a trade has since closed).
import { NextResponse } from 'next/server';
import { createClient } from '../../../../lib/supabaseServer.js';
import { decryptToken } from '../../../../lib/crypto/tokenCipher.js';
import { buildSyncedTrades } from '../../../../lib/deriv/syncAccount.js';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });

  const { accountId, limit } = await request.json().catch(() => ({}));

  let query = supabase.from('deriv_accounts').select('*').eq('user_id', user.id);
  if (accountId) query = query.eq('id', accountId);
  const { data: accounts, error: accError } = await query.limit(1);
  if (accError) return NextResponse.json({ error: accError.message }, { status: 500 });
  const account = accounts?.[0];
  if (!account) return NextResponse.json({ error: 'No connected Deriv account found' }, { status: 404 });

  let built;
  try {
    const token = decryptToken(account.encrypted_token);
    built = await buildSyncedTrades(token, { limit: limit || 20 });
  } catch (e) {
    return NextResponse.json({ error: `Couldn't read trade history: ${e.message}` }, { status: 502 });
  }

  const saved = [];
  const failed = [...built.skipped];
  for (const trade of built.trades) {
    const { data, error } = await supabase.from('trades').upsert(
      { user_id: user.id, ...trade },
      { onConflict: 'user_id,deriv_contract_id' }
    ).select().single();
    if (error) failed.push({ contract_id: trade.deriv_contract_id, reason: error.message });
    else saved.push(data);
  }

  await supabase.from('deriv_accounts').update({ last_synced_at: new Date().toISOString() }).eq('id', account.id);

  return NextResponse.json({
    synced: saved.length,
    totalContracts: built.totalContracts,
    skipped: failed,
  });
}
