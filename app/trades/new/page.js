'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

const inputStyle = { padding: '10px 12px', borderRadius: 6, border: '1px solid #333', background: '#1a1d23', color: '#e6e8eb' };
const buttonStyle = { padding: '10px 12px', borderRadius: 6, border: 'none', background: '#4f7cff', color: '#fff', cursor: 'pointer' };
const labelStyle = { fontSize: 12, color: '#9aa1ac', marginBottom: 4, display: 'block' };

export default function NewTradePage() {
  const [form, setForm] = useState({
    symbol: 'frxEURUSD', direction: 'bull', entryPrice: '', entryTime: '', slPrice: '', exitPrice: '', exitTime: '', notes: '',
  });
  const [status, setStatus] = useState(null);
  const [result, setResult] = useState(null);
  const router = useRouter();

  function set(field) { return (e) => setForm({ ...form, [field]: e.target.value }); }

  async function handleSubmit(e) {
    e.preventDefault();
    setStatus('Classifying and saving…');
    setResult(null);
    const res = await fetch('/api/classify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        symbol: form.symbol,
        direction: form.direction,
        entryPrice: Number(form.entryPrice),
        entryTime: form.entryTime,
        slPrice: Number(form.slPrice),
        exitPrice: form.exitPrice ? Number(form.exitPrice) : null,
        exitTime: form.exitTime || null,
        notes: form.notes || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) { setStatus(`Error: ${data.error}`); return; }
    setStatus(null);
    setResult(data.trade);
  }

  return (
    <div style={{ maxWidth: 480, margin: '40px auto', padding: 24 }}>
      <h1 style={{ fontSize: 20, marginBottom: 24 }}>Log a trade</h1>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <label style={labelStyle}>Symbol (Deriv code, e.g. frxEURUSD, frxXAUUSD)</label>
          <input value={form.symbol} onChange={set('symbol')} required style={{ ...inputStyle, width: '100%' }} />
        </div>
        <div>
          <label style={labelStyle}>Direction</label>
          <select value={form.direction} onChange={set('direction')} style={{ ...inputStyle, width: '100%' }}>
            <option value="bull">Bullish</option>
            <option value="bear">Bearish</option>
          </select>
        </div>
        <div>
          <label style={labelStyle}>Entry price</label>
          <input type="number" step="any" value={form.entryPrice} onChange={set('entryPrice')} required style={{ ...inputStyle, width: '100%' }} />
        </div>
        <div>
          <label style={labelStyle}>Entry time</label>
          <input type="datetime-local" value={form.entryTime} onChange={set('entryTime')} required style={{ ...inputStyle, width: '100%' }} />
        </div>
        <div>
          <label style={labelStyle}>Stop loss</label>
          <input type="number" step="any" value={form.slPrice} onChange={set('slPrice')} required style={{ ...inputStyle, width: '100%' }} />
        </div>
        <div>
          <label style={labelStyle}>Exit price (leave blank if still open)</label>
          <input type="number" step="any" value={form.exitPrice} onChange={set('exitPrice')} style={{ ...inputStyle, width: '100%' }} />
        </div>
        <div>
          <label style={labelStyle}>Exit time</label>
          <input type="datetime-local" value={form.exitTime} onChange={set('exitTime')} style={{ ...inputStyle, width: '100%' }} />
        </div>
        <div>
          <label style={labelStyle}>Notes</label>
          <textarea value={form.notes} onChange={set('notes')} rows={3} style={{ ...inputStyle, width: '100%', fontFamily: 'inherit' }} />
        </div>
        <button type="submit" style={buttonStyle}>Save & classify</button>
      </form>
      {status && <p style={{ marginTop: 16, color: '#9aa1ac' }}>{status}</p>}
      {result && (
        <div style={{ marginTop: 16, padding: 16, border: '1px solid #333', borderRadius: 8 }}>
          <div style={{ marginBottom: 8 }}>Saved. Detected tags:</div>
          {result.tags.length === 0 && <div style={{ color: '#9aa1ac' }}>None matched — tagged as "Other".</div>}
          {result.tags.map((t) => (
            <div key={t.tag} style={{ fontSize: 13, marginBottom: 4 }}>
              <b>{t.label}</b> — {t.detail}
            </div>
          ))}
          <div style={{ fontSize: 11, color: '#6b7280', marginTop: 8 }}>
            Checked: {result.classify_checked.join(', ') || 'none'} · Skipped (no data): {result.classify_skipped.join(', ') || 'none'}
          </div>
          <button onClick={() => router.push('/dashboard')} style={{ ...buttonStyle, marginTop: 12 }}>View dashboard</button>
        </div>
      )}
    </div>
  );
}
