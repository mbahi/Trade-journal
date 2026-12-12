// Authorized, account-scoped Deriv API calls — authorize, profit_table
// (closed contracts), proposal_open_contract (one contract's full
// detail), and portfolio (still-open contracts). This is deliberately a
// DIFFERENT endpoint than fetchCandles.js's: that one's path literally
// ends in `/public` and rejects `authorize` outright ("no recognized
// method in request") — account-scoped calls need Deriv's general-purpose
// endpoint instead, here using our own registered OAuth app ID (the one
// from developers.deriv.com) rather than a borrowed public one, since
// these calls carry real user authorization. Like fetchCandles.js, every
// call is a disposable open-request-close connection.
// ws.derivws.com failed to connect at all from our server (not a Deriv
// rejection — a network-level connection failure), while this host's
// /public path is proven reachable from the same server (fetchCandles.js
// uses it successfully in production). Trying the same host without the
// /public suffix, since account-scoped calls need something other than
// the public-only path but ws.derivws.com itself may be unreachable from
// Vercel's IP range (a plausible anti-bot measure on Deriv's side).
const APP_ID = '35dweckHmP0huHjxvl38u';
const WS_URL = `wss://api.derivws.com/trading/v1/options/ws?app_id=${APP_ID}`;

// `payload` of null means "just authorize and resolve with that response" —
// used by fetchAuthorizedAccount, which only needs the account info the
// authorize call itself returns, not a follow-up request.
function derivRequest(token, payload, { timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try { ws.close(); } catch (_e) { /* already closed/closing */ }
      fn(val);
    };
    const timeout = setTimeout(() => finish(reject, new Error(`Deriv API request timed out (url=${WS_URL})`)), timeoutMs);
    let authorized = false;
    ws.onopen = () => { ws.send(JSON.stringify({ authorize: token })); };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.error) { finish(reject, new Error(m.error.message)); return; }
      if (m.msg_type === 'authorize' && !authorized) {
        authorized = true;
        if (payload == null) { finish(resolve, m); return; }
        ws.send(JSON.stringify(payload));
        return;
      }
      finish(resolve, m);
    };
    // Surface whatever Node/undici actually gives us (an error code like
    // ENOTFOUND/ECONNREFUSED, or a TLS/handshake message) instead of a
    // flat "connection failed" — we've burned several guesses on the URL
    // itself without this and need the real diagnostic, not another guess.
    ws.onerror = (e) => {
      const detail = e?.error?.code || e?.error?.message || e?.message || JSON.stringify(e) || 'no detail available';
      finish(reject, new Error(`Deriv API connection failed: ${detail} (url=${WS_URL})`));
    };
    ws.onclose = (e) => {
      finish(reject, new Error(`Deriv API connection closed before responding: code=${e?.code}, reason=${e?.reason || 'none'} (url=${WS_URL})`));
    };
  });
}

// Plain HTTPS probe for a host — unlike the WebSocket 'error' event (which
// the spec deliberately strips of all detail, so it told us nothing),
// fetch() surfaces the real underlying network error (DNS failure,
// refused connection, TLS rejection, etc.) via err.cause.code. Any HTTP
// response at all — even a 4xx — means DNS+TCP+TLS all succeeded and the
// problem is specific to the WebSocket upgrade, not basic connectivity.
async function probeHost(httpsUrl) {
  try {
    const res = await fetch(httpsUrl, { method: 'GET', signal: AbortSignal.timeout(8000) });
    return `reachable, HTTP ${res.status}`;
  } catch (e) {
    const code = e?.cause?.code || e?.code || e?.name || 'unknown';
    return `unreachable: ${code} (${e.message})`;
  }
}

export async function probeDerivHosts() {
  const [a, b] = await Promise.all([
    probeHost('https://api.derivws.com/trading/v1/options/ws'),
    probeHost('https://ws.derivws.com/websockets/v3'),
  ]);
  return { 'api.derivws.com': a, 'ws.derivws.com': b };
}

// Validates a personal API token and returns the account it belongs to
// (loginid, currency, is_virtual) — used when the user pastes a token
// directly instead of going through the OAuth browser redirect.
export async function fetchAuthorizedAccount(token) {
  const m = await derivRequest(token, null);
  if (!m.authorize) throw new Error('Deriv did not return account details for this token');
  return m.authorize;
}

// Most-recent closed contracts, newest first. `description:1` asks Deriv
// to include the human-readable longcode alongside each transaction.
export async function fetchProfitTable(token, { limit = 20, offset = 0 } = {}) {
  const m = await derivRequest(token, { profit_table: 1, description: 1, limit, offset, sort: 'DESC' });
  return m.profit_table?.transactions ?? [];
}

// Full detail for one contract — underlying, contract_type, entry/exit
// spot, limit_order (stop_loss/take_profit), sell_time, etc. Despite the
// name, this also returns full detail for already-sold contracts, not
// just open ones.
export async function fetchContractDetail(token, contractId) {
  const m = await derivRequest(token, { proposal_open_contract: 1, contract_id: contractId });
  return m.proposal_open_contract ?? null;
}

export async function fetchOpenPortfolio(token) {
  const m = await derivRequest(token, { portfolio: 1 });
  return m.portfolio?.contracts ?? [];
}
