// Liquidity sweep + CHoCH (change of character) detectors, ported from
// Dochian_Trend's TD-SFC strategy (findH1SweepBull/Bear, findH1ChochBull/
// Bear) — generalized to run against whatever timeframe's candles are
// passed in, not hardcoded to H1. A sweep wicks through a recent swing
// and reclaims it the same candle; CHoCH is a displacement close back
// through the prior opposing swing within `chochWindow` bars of the sweep.

import { findLastSwingHigh, findLastSwingLow, isDisplacementCandle } from './swings.js';

const DEFAULT_SWING_N = 2;
const DEFAULT_SWEEP_WINDOW = 3;
const DEFAULT_SWEEP_RECENCY_BARS = 20;
const DEFAULT_CHOCH_WINDOW = 10;
const DEFAULT_DISP_MULT = 1.5;

export function findSweepBull(candles, opts = {}) {
  const lb = opts.swingN ?? DEFAULT_SWING_N;
  const sweepWindow = opts.sweepWindow ?? DEFAULT_SWEEP_WINDOW;
  const recency = opts.recencyBars ?? DEFAULT_SWEEP_RECENCY_BARS;
  const floor = Math.max(lb + 1, candles.length - 1 - recency);
  for (let i = candles.length - 1; i >= floor; i--) {
    const swingIdx = findLastSwingLow(candles, lb, i - 1);
    if (swingIdx < 0 || i - swingIdx > sweepWindow) continue;
    const level = candles[swingIdx].low;
    if (candles[i].low < level && candles[i].close > level) return { sweepIdx: i, sweptLevel: level, swingIdx };
  }
  return null;
}

export function findSweepBear(candles, opts = {}) {
  const lb = opts.swingN ?? DEFAULT_SWING_N;
  const sweepWindow = opts.sweepWindow ?? DEFAULT_SWEEP_WINDOW;
  const recency = opts.recencyBars ?? DEFAULT_SWEEP_RECENCY_BARS;
  const floor = Math.max(lb + 1, candles.length - 1 - recency);
  for (let i = candles.length - 1; i >= floor; i--) {
    const swingIdx = findLastSwingHigh(candles, lb, i - 1);
    if (swingIdx < 0 || i - swingIdx > sweepWindow) continue;
    const level = candles[swingIdx].high;
    if (candles[i].high > level && candles[i].close < level) return { sweepIdx: i, sweptLevel: level, swingIdx };
  }
  return null;
}

export function findChochBull(candles, sweepIdx, opts = {}) {
  const lb = opts.swingN ?? DEFAULT_SWING_N;
  const dispMult = opts.dispMult ?? DEFAULT_DISP_MULT;
  const chochWindow = opts.chochWindow ?? DEFAULT_CHOCH_WINDOW;
  const hIdx = findLastSwingHigh(candles, lb, sweepIdx - 1);
  if (hIdx < 0) return null;
  const level = candles[hIdx].high;
  const ceil = Math.min(candles.length - 1, sweepIdx + chochWindow);
  for (let i = sweepIdx + 1; i <= ceil; i++) {
    if (candles[i].close > level && isDisplacementCandle(candles, i, dispMult, true)) return { chochIdx: i, brokenLevel: level };
  }
  return null;
}

export function findChochBear(candles, sweepIdx, opts = {}) {
  const lb = opts.swingN ?? DEFAULT_SWING_N;
  const dispMult = opts.dispMult ?? DEFAULT_DISP_MULT;
  const chochWindow = opts.chochWindow ?? DEFAULT_CHOCH_WINDOW;
  const lIdx = findLastSwingLow(candles, lb, sweepIdx - 1);
  if (lIdx < 0) return null;
  const level = candles[lIdx].low;
  const ceil = Math.min(candles.length - 1, sweepIdx + chochWindow);
  for (let i = sweepIdx + 1; i <= ceil; i++) {
    if (candles[i].close < level && isDisplacementCandle(candles, i, dispMult, false)) return { chochIdx: i, brokenLevel: level };
  }
  return null;
}

// Sweep then CHoCH, same direction — an AND, not an OR (CHoCH confirms
// the sweep was real, per Dochian_Trend's TD-SFC design).
export function findSweepChoch(candles, dir, opts = {}) {
  const sweep = dir === 'bull' ? findSweepBull(candles, opts) : findSweepBear(candles, opts);
  if (!sweep) return null;
  const choch = dir === 'bull' ? findChochBull(candles, sweep.sweepIdx, opts) : findChochBear(candles, sweep.sweepIdx, opts);
  if (!choch) return null;
  return { pattern: 'sweep_choch', sweep, choch };
}
