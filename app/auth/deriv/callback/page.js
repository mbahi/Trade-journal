'use client';

// Deriv's OAuth redirect hands back one or more accounts as acct1/token1/
// cur1, acct2/token2/cur2, ... — documented as query params, but parsed
// defensively from the URL hash too, since this flow hasn't been run
// live yet and the exact delivery (query vs. fragment) needs confirming
// against a real redirect rather than assumed from memory.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

const buttonStyle = { display: 'block', width: '100%', marginBottom: 8, padding: 12, borderRadius: 6, border: '1px solid #333', background: '#1a1d23', color: '#e6e8eb', cursor: 'pointer', textAlign: 'left', fontSize: 14 };

function parseAccounts(params) {
  const accounts = [];
  for (let i = 1; params.has(`acct${i}`); i++) {
    accounts.push({ loginid: params.get(`acct${i}`), token: params.get(`token${i}`), currency: params.get(`cur${i}`) });
  }
  return accounts;
}

export default function DerivCallbackPage() {
  const [status, setStatus] = useState('Reading accounts from Deriv…');
  const [accounts, setAccounts] = useState([]);
  const router = useRouter();

  useEffect(() => {
    const fromQuery = parseAccounts(new URLSearchParams(window.location.search));
    const fromHash = parseAccounts(new URLSearchParams(window.location.hash.replace(/^#/, '')));
    const found = fromQuery.length ? fromQuery : fromHash;
    if (!found.length) { setStatus('No Deriv accounts found in the redirect — the connection may have been cancelled or denied.'); return; }
    setAccounts(found);
    setStatus(null);
  }, []);

  async function connect(acc) {
    setStatus(`Connecting ${acc.loginid}…`);
    try {
      const res = await fetch('/api/deriv/connect', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(acc),
      });
      const data = await res.json();
      if (!res.ok) { setStatus(`Error: ${data.error}`); return; }
      router.push('/settings?connected=1');
    } catch (e) {
      setStatus(`Error: ${e.message}`);
    }
  }

  return (
    <div style={{ maxWidth: 480, margin: '40px auto', padding: 24 }}>
      <h1 style={{ fontSize: 20, marginBottom: 16 }}>Connect a Deriv account</h1>
      {status && <p style={{ color: '#9aa1ac' }}>{status}</p>}
      {accounts.length > 0 && <p style={{ fontSize: 13, color: '#9aa1ac', marginBottom: 12 }}>Pick which account to sync trades from:</p>}
      {accounts.map((a) => (
        <button key={a.loginid} onClick={() => connect(a)} style={buttonStyle}>
          {a.loginid} — {a.currency}{a.loginid?.startsWith('VRTC') ? ' (demo)' : ' (real)'}
        </button>
      ))}
    </div>
  );
}
