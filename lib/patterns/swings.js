// Ported from Dochian_Trend (mbahi/Dochian_Trend, index.html), where these
// functions are already extraction-tested as the shared primitives every
// strategy there reuses. Candle arrays here are chronological (0=oldest,
// end=newest), each candle shaped {epoch, open, high, low, close}.

export function findLastSwingHigh(c, lb, beforeIndex) {
  for (let i = beforeIndex; i >= lb; i--) {
    if (i + lb >= c.length) continue;
    let ok = true;
    for (let j = 1; j <= lb; j++) {
      if (c[i].high < c[i - j].high || c[i].high < c[i + j].high) { ok = false; break; }
    }
    if (ok) return i;
  }
  return -1;
}

export function findLastSwingLow(c, lb, beforeIndex) {
  for (let i = beforeIndex; i >= lb; i--) {
    if (i + lb >= c.length) continue;
    let ok = true;
    for (let j = 1; j <= lb; j++) {
      if (c[i].low > c[i - j].low || c[i].low > c[i + j].low) { ok = false; break; }
    }
    if (ok) return i;
  }
  return -1;
}

// ATR measured on the PRIOR `period` bars (idx-1 back), not including the
// candle being judged — otherwise a huge candle would inflate its own
// threshold and could never fail to qualify as displacement.
export function computeATR(c, idx, period) {
  if (idx < period) return null;
  let sum = 0;
  for (let i = idx - period + 1; i <= idx; i++) {
    const prevClose = i > 0 ? c[i - 1].close : c[i].open;
    const tr = Math.max(c[i].high - c[i].low, Math.abs(c[i].high - prevClose), Math.abs(c[i].low - prevClose));
    sum += tr;
  }
  return sum / period;
}

export function isDisplacementCandle(c, idx, mult, bullish) {
  if (idx < 1) return false;
  const atr = computeATR(c, idx - 1, 14);
  if (!atr) return false;
  const body = c[idx].close - c[idx].open;
  return bullish ? (body >= mult * atr && c[idx].close > c[idx].open)
                 : ((-body) >= mult * atr && c[idx].close < c[idx].open);
}

// 3-candle imbalance (candle1.high < candle3.low for bullish, mirrored for
// bearish), with mitigation tracked forward from the gap's own confirming
// candle.
export function computeFVGs(c) {
  const fvgs = [];
  for (let i = 2; i < c.length; i++) {
    if (c[i].low > c[i - 2].high) {
      fvgs.push({ start: i - 2, end: i, top: c[i].low, bottom: c[i - 2].high, direction: 'bull', mitigated: false, mitIndex: null });
    }
    if (c[i].high < c[i - 2].low) {
      fvgs.push({ start: i - 2, end: i, top: c[i - 2].low, bottom: c[i].high, direction: 'bear', mitigated: false, mitIndex: null });
    }
  }
  for (const g of fvgs) {
    for (let j = g.end + 1; j < c.length; j++) {
      if (c[j].low <= g.top && c[j].high >= g.bottom) { g.mitigated = true; g.mitIndex = j; break; }
    }
  }
  return fvgs;
}
