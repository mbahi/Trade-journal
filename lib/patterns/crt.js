// D1 bias/zone detectors, ported from Dochian_Trend's CRT + Engulfing
// strategy (buildCRTCandidateFrom and friends). D1 validates via EITHER a
// 3-candle CRT (range candle -> sweep+reclaim candle -> continuation
// candle) OR a 3-candle Engulfing (engulfed -> engulfing -> continuation)
// — either is sufficient, not both. Candle arrays are chronological
// (0=oldest, end=newest); these all read the LAST 3 candles in the array.

// d1Extreme is the price beyond which the D1 read itself is wrong — the
// CRT branch's sweep wick, or the Engulfing branch's combined two-candle
// extreme. Not used for stop placement here (the M10 confirmation zone's
// own extreme is used instead, same as Dochian_Trend) — kept for
// reference/display.

export function findD1CRTBull(d1) {
  const n = d1.length; if (n < 3) return null;
  const i = n - 1;
  const c1 = d1[i - 2], c2 = d1[i - 1], c3 = d1[i];
  const sweeps = c2.low < c1.low && c2.close > c1.low && c2.close <= c1.high;
  if (!sweeps) return null;
  if (!(c3.close > c2.close)) return null; // candle 3: confirms by continuing further
  return {
    c1Idx: i - 2, c2Idx: i - 1, c3Idx: i, pattern: 'crt',
    rangeHigh: c1.high, rangeLow: c1.low, rangeMid: (c1.high + c1.low) / 2, d1Extreme: c2.low,
  };
}

export function findD1CRTBear(d1) {
  const n = d1.length; if (n < 3) return null;
  const i = n - 1;
  const c1 = d1[i - 2], c2 = d1[i - 1], c3 = d1[i];
  const sweeps = c2.high > c1.high && c2.close < c1.high && c2.close >= c1.low;
  if (!sweeps) return null;
  if (!(c3.close < c2.close)) return null;
  return {
    c1Idx: i - 2, c2Idx: i - 1, c3Idx: i, pattern: 'crt',
    rangeHigh: c1.high, rangeLow: c1.low, rangeMid: (c1.high + c1.low) / 2, d1Extreme: c2.high,
  };
}

// Engulfing has no natural "range" the way CRT does — the engulfing
// candle's own high/low stand in as the key levels (it's the candle that
// actually defines the reversal zone).
export function findD1EngulfingBull(d1) {
  const n = d1.length; if (n < 3) return null;
  const i = n - 1;
  const c1 = d1[i - 2], c2 = d1[i - 1], c3 = d1[i];
  const c1Top = Math.max(c1.open, c1.close), c1Bot = Math.min(c1.open, c1.close);
  const engulfs = c2.close > c2.open && c2.open <= c1Bot && c2.close >= c1Top;
  if (!engulfs) return null;
  if (!(c3.close > c2.high)) return null; // candle 3: confirms by closing beyond candle 2's extreme
  return {
    c1Idx: i - 2, c2Idx: i - 1, c3Idx: i, pattern: 'engulfing',
    rangeHigh: c2.high, rangeLow: c2.low, rangeMid: (c2.high + c2.low) / 2, d1Extreme: Math.min(c1.low, c2.low),
  };
}

export function findD1EngulfingBear(d1) {
  const n = d1.length; if (n < 3) return null;
  const i = n - 1;
  const c1 = d1[i - 2], c2 = d1[i - 1], c3 = d1[i];
  const c1Top = Math.max(c1.open, c1.close), c1Bot = Math.min(c1.open, c1.close);
  const engulfs = c2.close < c2.open && c2.open >= c1Top && c2.close <= c1Bot;
  if (!engulfs) return null;
  if (!(c3.close < c2.low)) return null;
  return {
    c1Idx: i - 2, c2Idx: i - 1, c3Idx: i, pattern: 'engulfing',
    rangeHigh: c2.high, rangeLow: c2.low, rangeMid: (c2.high + c2.low) / 2, d1Extreme: Math.max(c1.high, c2.high),
  };
}

// CRT checked first, Engulfing as fallback — arbitrary but deterministic
// precedence; this is an OR gate, not a ranking.
export function findD1Validation(d1, dir) {
  if (!d1 || d1.length < 3) return null;
  const crt = dir === 'bull' ? findD1CRTBull(d1) : findD1CRTBear(d1);
  if (crt) return crt;
  return dir === 'bull' ? findD1EngulfingBull(d1) : findD1EngulfingBear(d1);
}
