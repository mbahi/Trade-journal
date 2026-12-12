// Fetches historical candles from Deriv's public WebSocket API — same
// approach Dochian_Trend uses, chosen here because it's free, needs no
// API key, and already covers forex, synthetics, commodities, and stocks.
// A trade logged against a non-Deriv symbol simply can't be classified
// yet (classifyTrade's `skipped` list makes that visible rather than
// silently wrong) — adding another data source later is a config change,
// not a rewrite, since classifyTrade only cares about the candle shape.

// Same endpoint + app_id Dochian_Trend uses in production — not Deriv's
// generic public demo endpoint (ws.derivws.com, app_id=1089), which is
// shared across countless tutorials/apps and prone to connection failures
// under that shared load.
const APP_ID = '33TNMQDPo552FXscNPURC';
const WS_URL = `wss://api.derivws.com/trading/v1/options/ws/public?app_id=${APP_ID}`;

// `end` is a unix-seconds epoch — fetches the `count` candles at that
// granularity ending at or before it, so a trade's own entry time can be
// used directly with no lookahead into candles that didn't exist yet.
export function fetchCandles(symbol, granularity, count, end) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    const timeout = setTimeout(() => { ws.close(); reject(new Error(`Deriv candle fetch timed out (${symbol} @ ${granularity}s)`)); }, 15000);
    ws.onopen = () => {
      ws.send(JSON.stringify({
        ticks_history: symbol, style: 'candles', granularity, count, end: String(end),
      }));
    };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.msg_type !== 'candles') return;
      clearTimeout(timeout);
      ws.close();
      if (m.error) { reject(new Error(m.error.message)); return; }
      resolve(m.candles.map((c) => ({ epoch: c.epoch, open: +c.open, high: +c.high, low: +c.low, close: +c.close })));
    };
    ws.onerror = () => { clearTimeout(timeout); reject(new Error(`Deriv WS connection failed (${symbol})`)); };
  });
}

// Fetches the latest available price for a symbol — the close of the most
// recent 1-minute candle — for auto-filling a trade's entry price. Callers
// still log the entry price they actually got, not this: it's a default to
// speed up data entry, not the source of truth for the trade itself.
export async function fetchCurrentPrice(symbol) {
  // count:2 rather than 1 — some symbols have been seen rejecting a
  // single-candle request; asking for a couple of bars is just as cheap
  // and we only use the most recent one anyway.
  const candles = await fetchCandles(symbol, 60, 2, 'latest');
  if (!candles.length) throw new Error(`No recent price for ${symbol}`);
  return candles[candles.length - 1].close;
}

// Fetches every timeframe classifyTrade can use, all ending at the
// trade's own entry time, in one call.
export async function fetchCandlesByTf(symbol, entryEpoch) {
  const specs = [
    [86400, 60], // D1 — 60 days of daily bars, enough for the 3-candle checks with room to spare
    [600, 60],   // M10 — 60 bars (~10h) of pre/post-entry context
    [3600, 60],  // H1 — 60 bars (~2.5 days)
    [900, 60],   // M15 — 60 bars (~15h)
  ];
  const entries = await Promise.all(
    specs.map(async ([gran, count]) => {
      try {
        return [gran, await fetchCandles(symbol, gran, count, entryEpoch)];
      } catch (_e) {
        return [gran, null]; // a single timeframe failing shouldn't sink the whole classification
      }
    })
  );
  return Object.fromEntries(entries.filter(([, v]) => v !== null));
}
