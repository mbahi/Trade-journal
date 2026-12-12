// Auto-tags a logged trade by which pattern(s) its own entry matches,
// using only candles that had actually CLOSED at or before the trade's
// entry time — same no-lookahead discipline as Dochian_Trend's backtest
// engine (a pattern can't "explain" an entry using data that didn't
// exist yet). This is the single highest-stakes correctness property
// this module has: a candle's `epoch` is Deriv's convention for its OPEN
// time, not its close, so a naive "epoch <= entryEpoch" filter would let
// through the one bar that was STILL FORMING at the moment of entry —
// using its high/low/close, which include price action from after the
// trade was actually placed. windowUpTo requires the bar's own close
// time (epoch + granularity) to be at or before entryEpoch specifically
// to rule that out.
//
// Input shape:
//   classifyTrade({
//     direction: 'bull' | 'bear',
//     entryEpoch: <unix seconds>,
//     candlesByTf: { 86400: [...D1], 14400: [...H4], 3600: [...H1], 900: [...M15], 600: [...M10] }
//   })
// Each candle array must be chronological (0=oldest), {epoch, open, high, low, close}.
// Any timeframe can be omitted — its checks are simply skipped (reported
// as 'no data', not 'no match', so a thin result is distinguishable from
// a real miss).
//
// Output: { tags: [{tag, label, detail}], checked: [tf...], skipped: [tf...] }
// `tags` is empty when nothing matched — that's a real, honest result
// ("Other" in the UI), not a sign something broke. Every tag's `detail`
// includes the exact epoch(s) of the candle(s) it matched on, so the
// claim is independently checkable against the raw data rather than
// something you have to take on trust.

import { findD1Validation } from './crt.js';
import { findM10Confirmation } from './orderBlockStar.js';
import { findSweepChoch } from './sweepChoch.js';
import { computeFVGs, isDisplacementCandle } from './swings.js';

const GRANULARITY = { 86400: 86400, 14400: 14400, 3600: 3600, 900: 900, 600: 600 };

function windowUpTo(candles, epoch, granularity) {
  if (!candles || !candles.length) return null;
  let cut = candles.length;
  while (cut > 0 && candles[cut - 1].epoch + granularity > epoch) cut--;
  return cut > 0 ? candles.slice(0, cut) : null;
}

export function classifyTrade({ direction, entryEpoch, candlesByTf }) {
  const tags = [];
  const checked = [];
  const skipped = [];
  const dir = direction;

  // D1 CRT / Engulfing
  const d1 = windowUpTo(candlesByTf[86400], entryEpoch, GRANULARITY[86400]);
  if (d1 && d1.length >= 3) {
    checked.push('D1');
    const d1v = findD1Validation(d1, dir);
    if (d1v) {
      tags.push({
        tag: d1v.pattern === 'crt' ? 'crt' : 'engulfing',
        label: d1v.pattern === 'crt' ? 'CRT' : 'Engulfing',
        detail: d1v.pattern === 'crt'
          ? `D1 range [${d1v.rangeLow}, ${d1v.rangeHigh}] swept and reclaimed — range candle @${d1[d1v.c1Idx].epoch}, sweep @${d1[d1v.c2Idx].epoch}, confirm @${d1[d1v.c3Idx].epoch}`
          : `D1 engulfing candle @${d1[d1v.c2Idx].epoch}, confirmed @${d1[d1v.c3Idx].epoch}`,
      });
    }
  } else skipped.push('D1');

  // M10 Order Block / Star — floored to after D1's own confirmation candle
  // when D1 matched, otherwise just scanned over the trailing M10 window.
  const m10 = windowUpTo(candlesByTf[600], entryEpoch, GRANULARITY[600]);
  if (m10 && m10.length >= 20) {
    checked.push('M10');
    // Floored to D1's own last (confirming) candle when D1 data is present
    // — mirrors Dochian_Trend's "only the confirming candle is floored"
    // convention — otherwise just scans the trailing M10 window.
    const floorEpoch = d1 && d1.length ? d1[d1.length - 1].epoch : m10[Math.max(0, m10.length - 40)].epoch;
    const conf = findM10Confirmation(m10, dir, floorEpoch);
    if (conf) {
      const confirmIdx = conf.pattern === 'orderblock' ? conf.dispIdx : conf.cIdx;
      tags.push({
        tag: conf.pattern === 'orderblock' ? 'orderblock' : 'star',
        label: conf.pattern === 'orderblock' ? 'Order Block' : (dir === 'bull' ? 'Morning Star' : 'Evening Star'),
        detail: `M10 zone [${conf.zoneLow}, ${conf.zoneHigh}], confirmed @${m10[confirmIdx].epoch}`,
      });
    }
  } else skipped.push('M10');

  // Sweep + CHoCH — checked on H1 if present, else M15.
  const h1 = windowUpTo(candlesByTf[3600], entryEpoch, GRANULARITY[3600]);
  const m15 = windowUpTo(candlesByTf[900], entryEpoch, GRANULARITY[900]);
  const sweepSrc = (h1 && h1.length >= 30) ? h1 : (m15 && m15.length >= 30) ? m15 : null;
  if (sweepSrc) {
    checked.push(sweepSrc === h1 ? 'H1' : 'M15');
    const sc = findSweepChoch(sweepSrc, dir);
    if (sc) {
      tags.push({
        tag: 'sweep_choch',
        label: 'Sweep + CHoCH',
        detail: `swept ${sc.sweep.sweptLevel} @${sweepSrc[sc.sweep.sweepIdx].epoch}, CHoCH through ${sc.choch.brokenLevel} @${sweepSrc[sc.choch.chochIdx].epoch}`,
      });
    }
  } else skipped.push('H1/M15');

  // Unmitigated FVG in the trade's direction, formed in the M15 window
  // leading up to entry (checked independently — a trade can match FVG
  // alongside any of the structural patterns above, not instead of them).
  if (m15 && m15.length >= 5) {
    if (!checked.includes('M15')) checked.push('M15');
    const fvgs = computeFVGs(m15);
    const recent = fvgs.filter((g) => g.direction === dir && !g.mitigated && (m15.length - 1 - g.end) <= 20);
    if (recent.length) {
      const g = recent[recent.length - 1];
      tags.push({ tag: 'fvg', label: 'FVG', detail: `gap [${g.bottom}, ${g.top}] formed @${m15[g.start].epoch}-${m15[g.end].epoch}` });
    }
  }

  return { tags, checked, skipped };
}
