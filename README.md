# Trade Journal

Log a trade, and it tells you — automatically, from real historical
price data — which pattern it actually matched (Order Block, FVG, CRT,
Sweep + CHoCH, Morning/Evening Star, Engulfing). Over time, see which
patterns genuinely have an edge for you and which don't, instead of
guessing.

Born out of a year spent building and testing SMC/ICT-style trading
strategies (see the sibling project, Dochian_Trend) without ever landing
on one with real, validated evidence behind it. The pattern-detection
logic here is ported directly from that project, where it was already
built and extraction-tested — this app's job is to apply it honestly to
real trades instead of just backtests.

See `SETUP.md` to get a local copy running (needs a free Supabase
project, no API keys or payment required for v1).

## Why this should be more rigorous than the alternatives

A couple of existing products already auto-tag trades by setup type —
one uses an LLM to guess from a chart image, another applies simple
user-defined rules. Ours is meant to be different on three specific,
checkable points, not just a claim:

1. **Deterministic, not a guess.** Every tag comes from the exact same
   rule-based detection logic already built and tested in Dochian_Trend
   (3-candle CRT/Engulfing, Order Block, Morning/Evening Star,
   Sweep+CHoCH, FVG) — re-run against real fetched OHLC data, not an AI's
   visual impression of a chart.
2. **No-lookahead, enforced at the data layer.** A trade can only be
   tagged using candles that had actually *closed* before its entry time
   — not just candles whose open time was earlier, which would let a
   still-forming bar's eventual high/low/close leak in. This exact class
   of bug was caught and fixed here (see `lib/patterns/classifyTrade.js`)
   before any real trade was logged against it — there's a regression
   test for it, not just a one-time fix.
3. **Transparent, not a black box.** Every matched tag's detail includes
   the exact candle epoch(s) it matched on, so the claim can be checked
   against the raw data independently rather than trusted on faith.

## Stack

- **Next.js** (App Router) — pages, auth flow, API routes.
- **Supabase** — auth + Postgres, with Row Level Security so every user
  only ever sees their own trades.
- **Deriv's public WebSocket API** — free historical candle data for
  auto-classification, no API key needed.

## Status

Early skeleton, not yet deployed or used on a real trade. See the
bottom of `SETUP.md` for exactly what's real vs. still a placeholder.
