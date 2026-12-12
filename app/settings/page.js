'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '../../lib/supabaseClient.js';

const buttonStyle = { padding: '10px 12px', borderRadius: 6, border: 'none', background: '#4f7cff', color: '#fff', cursor: 'pointer', fontSize: 14 };
const smallButtonStyle = { ...buttonStyle, padding: '6px 10px', fontSize: 12, background: '#2a2e37' };

export default function SettingsPage() {
  const [accounts, setAccounts] = useState(null);
  const [syncStatus, setSyncStatus] = useState({});

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data } = await supabase.from('deriv_accounts').select('*').order('created_at', { ascending: false });
      setAccounts(data || []);
    })();
  }, []);

  async function sync(accountId) {
    setSyncStatus((s) => ({ ...s, [accountId]: 'Syncing…' }));
    try {
      const res = await fetch('/api/deriv/sync', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId }),
      });
      const data = await res.json();
      if (!res.ok) { setSyncStatus((s) => ({ ...s, [accountId]: `Error: ${data.error}` })); return; }
      const skippedNote = data.skipped.length ? `, ${data.skipped.length} skipped` : '';
      setSyncStatus((s) => ({ ...s, [accountId]: `Synced ${data.synced} of ${data.totalContracts} recent contracts${skippedNote}.` }));
    } catch (e) {
      setSyncStatus((s) => ({ ...s, [accountId]: `Error: ${e.message}` }));
    }
  }

  const appId = process.env.NEXT_PUBLIC_DERIV_OAUTH_APP_ID;

  return (
    <div style={{ maxWidth: 560, margin: '40px auto', padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 20 }}>Settings</h1>
        <Link href="/dashboard" style={{ color: '#4f7cff' }}>Dashboard</Link>
      </div>

      <h2 style={{ fontSize: 14, color: '#9aa1ac', marginBottom: 12 }}>Deriv accounts</h2>

      {accounts === null && <p style={{ color: '#9aa1ac' }}>Loading…</p>}
      {accounts?.length === 0 && <p style={{ color: '#9aa1ac' }}>No Deriv account connected yet.</p>}

      {accounts?.map((a) => (
        <div key={a.id} style={{ border: '1px solid #333', borderRadius: 8, padding: 16, marginBottom: 12 }}>
          <div style={{ marginBottom: 8 }}>
            <b>{a.loginid}</b> — {a.currency}{a.is_virtual ? ' (demo)' : ' (real)'}
          </div>
          <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>
            Last synced: {a.last_synced_at ? new Date(a.last_synced_at).toLocaleString() : 'never'}
          </div>
          <button onClick={() => sync(a.id)} style={smallButtonStyle}>Sync now</button>
          {syncStatus[a.id] && <div style={{ fontSize: 12, color: '#9aa1ac', marginTop: 8 }}>{syncStatus[a.id]}</div>}
        </div>
      ))}

      {appId ? (
        <a href={`https://oauth.deriv.com/oauth2/authorize?app_id=${appId}`} style={{ ...buttonStyle, display: 'inline-block', textDecoration: 'none', marginTop: 8 }}>
          Connect {accounts?.length ? 'another' : 'a'} Deriv account
        </a>
      ) : (
        <p style={{ fontSize: 13, color: '#9aa1ac' }}>
          Deriv OAuth isn't configured yet — set NEXT_PUBLIC_DERIV_OAUTH_APP_ID.
        </p>
      )}
    </div>
  );
}
