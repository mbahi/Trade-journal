import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyTrade } from '../classifyTrade.js';

function c(open, high, low, close, epoch) { return { epoch, open, high, low, close }; }

test('classifies a real D1 CRT + M10 Order Block setup end-to-end', () => {
  const d1 = [
    c(100, 120, 90, 115, 1000),
    c(110, 111, 88, 95, 1000 + 86400),
    c(95, 101, 94, 99, 1000 + 2 * 86400),
  ];
  const d1ConfirmEpoch = d1[2].epoch + 86400;

  const bars = [];
  let t = d1ConfirmEpoch - 20 * 600;
  let price = 92;
  for (let i = 0; i < 18; i++) {
    const o = price;
    const h = price + 0.2 + i * 0.001;
    const l = price - 0.2 - i * 0.001;
    const cl = price + (i % 2 === 0 ? 0.05 : -0.05);
    bars.push(c(o, h, l, cl, t)); t += 600; price = cl;
  }
  while (t < d1ConfirmEpoch) t += 600;
  bars.push(c(price, price + 0.1, price - 0.6, price - 0.5, t)); t += 600; price -= 0.5;
  bars.push(c(price, price + 3.0, price - 0.05, price + 2.9, t)); t += 600; price += 2.9;
  const entryEpoch = t;
  for (let i = 0; i < 5; i++) { bars.push(c(price, price + 0.3, price - 0.3, price + 0.1, t)); t += 600; price += 0.1; }

  const result = classifyTrade({ direction: 'bull', entryEpoch, candlesByTf: { 86400: d1, 600: bars } });

  assert.ok(result.tags.some((tg) => tg.tag === 'crt'), 'should detect D1 CRT');
  assert.ok(result.tags.some((tg) => tg.tag === 'orderblock'), 'should detect M10 Order Block');
  assert.deepEqual(result.checked.sort(), ['D1', 'M10'].sort());
});

// Regression test for a real no-lookahead bug found and fixed in this
// file: a candle's `epoch` is its OPEN time, not its close. A window
// filter of `epoch <= entryEpoch` would wrongly include a bar that was
// still forming at the moment of entry — using its eventual high/low/
// close, which reflects price action from AFTER the trade was placed.
test('does not use a still-forming candle that had not closed yet at entry time (no-lookahead)', () => {
  const granularity = 600;
  // 19 padding bars: enough that classifyTrade's own `m10.length >= 20`
  // floor is still met AFTER the trap bar is correctly excluded (so a
  // pass means "checked and found nothing," not "skipped for being too
  // short to check at all"), while still landing the trap bar's index
  // within findM10Confirmation's default 20-bar scan window from the
  // array's start (classifyTrade's no-D1 floorEpoch fallback). Both
  // constraints matter: an earlier draft used fewer bars and the whole
  // M10 branch got skipped outright (too short to check, regardless of
  // the fix), and a draft before that used too many bars and the trap
  // bar fell outside the scan window regardless of the fix — both would
  // have made this test pass vacuously. Verified meaningful by running it
  // against both the fixed predicate and a deliberately-reverted buggy one
  // before trusting it: the buggy one visibly produces a false Order
  // Block match here.
  const paddingBars = 19;
  const barOpenEpoch = 10000;
  const entryEpoch = barOpenEpoch + 300; // 5 minutes into a 10-minute bar — not yet closed

  const bars = [];
  let t = barOpenEpoch - (paddingBars + 1) * granularity;
  let price = 100;
  for (let i = 0; i < paddingBars; i++) {
    const o = price;
    const h = price + 0.2 + i * 0.001;
    const l = price - 0.2 - i * 0.001;
    const cl = price + (i % 2 === 0 ? 0.05 : -0.05);
    bars.push(c(o, h, l, cl, t)); t += granularity; price = cl;
  }
  bars.push(c(price, price + 0.1, price - 0.4, price - 0.3, t)); t += granularity; price -= 0.3; // OB candle
  assert.equal(t, barOpenEpoch, 'test construction sanity check — OB candle must land exactly one bar before the trap bar');
  bars.push(c(price, price + 3.0, price - 0.05, price + 2.9, barOpenEpoch)); // still-forming trap bar

  const result = classifyTrade({ direction: 'bull', entryEpoch, candlesByTf: { 600: bars } });
  // Asserting `checked` includes M10 (not `skipped`) rules out the other
  // way this test could pass vacuously: the branch being skipped outright
  // for having too few bars, rather than being checked and correctly
  // finding no match.
  assert.ok(result.checked.includes('M10'), 'M10 must actually be checked, not skipped as too short');
  assert.ok(!result.tags.some((tg) => tg.tag === 'orderblock'),
    'must not tag Order Block using a candle that had not closed yet at the trade\'s entry time');
});
