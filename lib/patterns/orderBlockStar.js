// M10 confirmation detectors, ported from Dochian_Trend's CRT strategy
// (findM10OrderBlockBull/Bear, findM10MorningStar/EveningStar). Confirms
// via EITHER an Order Block (last opposing candle right before a
// displacement move) OR a Morning/Evening Star (3-candle reversal) —
// either is sufficient, within `window` bars of `floorEpoch`. Only the
// confirming candle itself is floored to at/after floorEpoch — the candle
// it reacts off of can be real history from before that point.

import { isDisplacementCandle } from './swings.js';

const DEFAULT_DISP_MULT = 1.5;
const DEFAULT_WINDOW = 20;
const DEFAULT_STAR_SMALL_FRAC = 0.5;

export function findOrderBlockBull(candles, floorEpoch, opts = {}) {
  const dispMult = opts.dispMult ?? DEFAULT_DISP_MULT;
  const window = opts.window ?? DEFAULT_WINDOW;
  const floorIdx = candles.findIndex((c) => c.epoch >= floorEpoch);
  if (floorIdx < 0) return null;
  const ceil = Math.min(candles.length - 1, floorIdx + window);
  for (let i = Math.max(floorIdx, 1); i <= ceil; i++) {
    const ob = candles[i - 1];
    if (ob.close < ob.open && isDisplacementCandle(candles, i, dispMult, true)) {
      return { pattern: 'orderblock', obIdx: i - 1, dispIdx: i, zoneHigh: ob.high, zoneLow: ob.low };
    }
  }
  return null;
}

export function findOrderBlockBear(candles, floorEpoch, opts = {}) {
  const dispMult = opts.dispMult ?? DEFAULT_DISP_MULT;
  const window = opts.window ?? DEFAULT_WINDOW;
  const floorIdx = candles.findIndex((c) => c.epoch >= floorEpoch);
  if (floorIdx < 0) return null;
  const ceil = Math.min(candles.length - 1, floorIdx + window);
  for (let i = Math.max(floorIdx, 1); i <= ceil; i++) {
    const ob = candles[i - 1];
    if (ob.close > ob.open && isDisplacementCandle(candles, i, dispMult, false)) {
      return { pattern: 'orderblock', obIdx: i - 1, dispIdx: i, zoneHigh: ob.high, zoneLow: ob.low };
    }
  }
  return null;
}

// Long opposing candle (A), small indecision candle (B), strong candle
// (C) closing back past A's body midpoint. The zone to re-enter on is B's
// own range — that's where the reversal actually pivoted.
export function findMorningStar(candles, floorEpoch, opts = {}) {
  const window = opts.window ?? DEFAULT_WINDOW;
  const smallFrac = opts.smallFrac ?? DEFAULT_STAR_SMALL_FRAC;
  const floorIdx = candles.findIndex((c) => c.epoch >= floorEpoch);
  if (floorIdx < 0) return null;
  const ceil = Math.min(candles.length - 1, floorIdx + window);
  for (let i = Math.max(floorIdx, 2); i <= ceil; i++) {
    const A = candles[i - 2], B = candles[i - 1], C = candles[i];
    const aBody = Math.abs(A.open - A.close), bBody = Math.abs(B.open - B.close), cBody = Math.abs(C.open - C.close);
    const aMid = (A.open + A.close) / 2;
    if (A.close < A.open && bBody < aBody * smallFrac && bBody < cBody * smallFrac
        && C.close > C.open && C.close > aMid) {
      return { pattern: 'star', aIdx: i - 2, bIdx: i - 1, cIdx: i, zoneHigh: B.high, zoneLow: B.low };
    }
  }
  return null;
}

export function findEveningStar(candles, floorEpoch, opts = {}) {
  const window = opts.window ?? DEFAULT_WINDOW;
  const smallFrac = opts.smallFrac ?? DEFAULT_STAR_SMALL_FRAC;
  const floorIdx = candles.findIndex((c) => c.epoch >= floorEpoch);
  if (floorIdx < 0) return null;
  const ceil = Math.min(candles.length - 1, floorIdx + window);
  for (let i = Math.max(floorIdx, 2); i <= ceil; i++) {
    const A = candles[i - 2], B = candles[i - 1], C = candles[i];
    const aBody = Math.abs(A.open - A.close), bBody = Math.abs(B.open - B.close), cBody = Math.abs(C.open - C.close);
    const aMid = (A.open + A.close) / 2;
    if (A.close > A.open && bBody < aBody * smallFrac && bBody < cBody * smallFrac
        && C.close < C.open && C.close < aMid) {
      return { pattern: 'star', aIdx: i - 2, bIdx: i - 1, cIdx: i, zoneHigh: B.high, zoneLow: B.low };
    }
  }
  return null;
}

// Order Block checked first, Star as fallback — an OR gate, not a ranking.
export function findM10Confirmation(candles, dir, floorEpoch, opts = {}) {
  if (dir === 'bull') {
    return findOrderBlockBull(candles, floorEpoch, opts) || findMorningStar(candles, floorEpoch, opts);
  }
  return findOrderBlockBear(candles, floorEpoch, opts) || findEveningStar(candles, floorEpoch, opts);
}
