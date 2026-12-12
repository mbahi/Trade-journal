// Pulls a Deriv Multiplier account's trade history and maps it into this
// app's trade shape, reusing the exact same no-lookahead classification
// path as a manually-logged trade (see app/api/classify/route.js) so a
// synced trade is tagged with the same rigor, not a weaker shortcut.
//
// IMPORTANT CAVEAT, unverified against a real account's actual response:
// Deriv's documented field names for Multiplier contracts are used here
// (contract_type MULTUP/MULTDOWN, entry_spot/exit_spot, limit_order.stop_loss),
// but a Multiplier's stop-loss can be set as a currency amount rather than
// a price level, in which case no price-based sl_price can be recovered
// and it's left null rather than guessed (see mapContractToTrade). Treat
// the `skipped`/per-row detail in the sync response as the source of
// truth for what actually came back, and adjust the mapping below once
// real data has been seen — don't assume this is exactly right yet.
import { fetchProfitTable, fetchContractDetail } from './derivApi.js';
import { fetchCandlesByTf } from './fetchCandles.js';
import { classifyTrade } from '../patterns/classifyTrade.js';

function mapContractToTrade(detail) {
  const direction = detail.contract_type === 'MULTUP' ? 'bull' : detail.contract_type === 'MULTDOWN' ? 'bear' : null;
  if (!direction) return { error: `unrecognized contract_type: ${detail.contract_type}` };

  const entryPrice = detail.entry_spot ?? detail.entry_tick ?? null;
  const exitPrice = detail.is_sold ? (detail.exit_spot ?? detail.exit_tick ?? null) : null;
  const slOrder = detail.limit_order?.stop_loss;
  const slPrice = slOrder?.value_spot ?? slOrder?.barrier ?? null;

  if (entryPrice == null || !detail.date_start) return { error: 'missing entry price or start time' };

  return {
    row: {
      deriv_contract_id: detail.contract_id,
      symbol: detail.underlying,
      direction,
      entry_price: entryPrice,
      entry_time: new Date(detail.date_start * 1000).toISOString(),
      sl_price: slPrice,
      exit_price: exitPrice,
      exit_time: detail.is_sold && detail.sell_time ? new Date(detail.sell_time * 1000).toISOString() : null,
    },
  };
}

function computeResult(row) {
  if (row.exit_price == null) return { result: 'open', rMultiple: null };
  if (row.sl_price == null) return { result: null, rMultiple: null }; // closed, but no price-based risk to score against
  const risk = Math.abs(row.entry_price - row.sl_price);
  if (!risk) return { result: null, rMultiple: null };
  const moved = row.direction === 'bull' ? row.exit_price - row.entry_price : row.entry_price - row.exit_price;
  const rMultiple = moved / risk;
  return { result: rMultiple > 0 ? 'win' : rMultiple < 0 ? 'loss' : 'breakeven', rMultiple };
}

// Fetches + maps the account's recent closed contracts. Does not touch
// the database itself — the caller (app/api/deriv/sync/route.js) owns
// the upsert, so this stays testable without a live Supabase connection.
export async function buildSyncedTrades(token, { limit = 20 } = {}) {
  const transactions = await fetchProfitTable(token, { limit });
  const contractIds = transactions.map((t) => t.contract_id).filter(Boolean);

  const details = await Promise.all(contractIds.map(async (id) => {
    try { return await fetchContractDetail(token, id); }
    catch (e) { return { contract_id: id, _fetchError: e.message }; }
  }));

  const rows = [];
  const skipped = [];
  for (const detail of details) {
    if (detail._fetchError) { skipped.push({ contract_id: detail.contract_id, reason: detail._fetchError }); continue; }
    const mapped = mapContractToTrade(detail);
    if (mapped.error) { skipped.push({ contract_id: detail.contract_id, reason: mapped.error }); continue; }
    rows.push(mapped.row);
  }

  const built = [];
  for (const row of rows) {
    let tags = [], checked = [], skippedTfs = ['D1', 'M10', 'H1/M15'];
    try {
      const entryEpoch = Math.floor(new Date(row.entry_time).getTime() / 1000);
      const candlesByTf = await fetchCandlesByTf(row.symbol, entryEpoch);
      const classification = classifyTrade({ direction: row.direction, entryEpoch, candlesByTf });
      tags = classification.tags; checked = classification.checked; skippedTfs = classification.skipped;
    } catch (_e) {
      // Classification failing shouldn't drop the trade itself — same
      // fallback behavior as the manual-entry path.
    }
    const { result, rMultiple } = computeResult(row);
    built.push({
      ...row,
      result, r_multiple: rMultiple,
      source: 'deriv_sync',
      tags, classify_checked: checked, classify_skipped: skippedTfs,
    });
  }

  return { trades: built, skipped, totalContracts: contractIds.length };
}
