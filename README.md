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

## Stack

- **Next.js** (App Router) — pages, auth flow, API routes.
- **Supabase** — auth + Postgres, with Row Level Security so every user
  only ever sees their own trades.
- **Deriv's public WebSocket API** — free historical candle data for
  auto-classification, no API key needed.

## Status

Early skeleton, not yet deployed or used on a real trade. See the
bottom of `SETUP.md` for exactly what's real vs. still a placeholder.
