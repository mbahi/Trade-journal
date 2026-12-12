// Authorized, account-scoped Deriv API calls — profit_table (closed
// contracts), proposal_open_contract (one contract's full detail), and
// portfolio (still-open contracts). Same endpoint/app_id as
// fetchCandles.js's public candle fetches, but each request here opens
// with `authorize: <token>` first since these return account data, not
// public market data. Like fetchCandles.js, every call is a disposable
// open-request-close connection — there's no ongoing session to keep
// alive, just a handful of one-shot questions per sync.
const APP_ID = '33TNMQDPo552FXscNPURC';
const WS_URL = `wss://api.derivws.com/trading/v1/options/ws/public?app_id=${APP_ID}`;

// `payload` of null means "just authorize and resolve with that response" —
// used by fetchAuthorizedAccount, which only needs the account info the
// authorize call itself returns, not a follow-up request.
function derivRequest(token, payload, { timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    const timeout = setTimeout(() => { ws.close(); reject(new Error('Deriv API request timed out')); }, timeoutMs);
    let authorized = false;
    ws.onopen = () => { ws.send(JSON.stringify({ authorize: token })); };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.error) { clearTimeout(timeout); ws.close(); reject(new Error(m.error.message)); return; }
      if (m.msg_type === 'authorize' && !authorized) {
        authorized = true;
        if (payload == null) { clearTimeout(timeout); ws.close(); resolve(m); return; }
        ws.send(JSON.stringify(payload));
        return;
      }
      clearTimeout(timeout);
      ws.close();
      resolve(m);
    };
    ws.onerror = () => { clearTimeout(timeout); reject(new Error('Deriv API connection failed')); };
  });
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
