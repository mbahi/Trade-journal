'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { fetchCurrentPrice } from '../../../lib/deriv/fetchCandles';

const inputStyle = { padding: '10px 12px', borderRadius: 6, border: '1px solid #333', background: '#1a1d23', color: '#e6e8eb' };
const buttonStyle = { padding: '10px 12px', borderRadius: 6, border: 'none', background: '#4f7cff', color: '#fff', cursor: 'pointer' };
const smallButtonStyle = { ...buttonStyle, padding: '6px 10px', fontSize: 12, background: '#2a2e37' };
const labelStyle = { fontSize: 12, color: '#9aa1ac', marginBottom: 4, display: 'block' };

// Deriv's own symbol codes, grouped the same way Dochian_Trend's picker
// groups them — a fixed, curated list rather than a live lookup, since
// these codes rarely change and a dropdown only needs to rule out typos.
const SYMBOL_GROUPS = [
  { label: 'Forex / Metals', options: [
    ['frxEURUSD', 'EUR/USD'], ['frxGBPUSD', 'GBP/USD'], ['frxUSDJPY', 'USD/JPY'],
    ['frxAUDUSD', 'AUD/USD'], ['frxUSDCAD', 'USD/CAD'], ['frxUSDCHF', 'USD/CHF'],
    ['frxNZDUSD', 'NZD/USD'], ['frxEURGBP', 'EUR/GBP'], ['frxEURJPY', 'EUR/JPY'],
    ['frxGBPJPY', 'GBP/JPY'], ['frxXAUUSD', 'XAU/USD (Gold)'], ['frxXAGUSD', 'XAG/USD (Silver)'],
  ] },
  { label: 'Volatility Indices', options: [
    ['R_10', 'Volatility 10'], ['R_25', 'Volatility 25'], ['R_50', 'Volatility 50'],
    ['R_75', 'Volatility 75'], ['R_100', 'Volatility 100'],
  ] },
  { label: 'Volatility (1s)', options: [
    ['1HZ10V', 'Volatility 10 (1s)'], ['1HZ25V', 'Volatility 25 (1s)'],
    ['1HZ50V', 'Volatility 50 (1s)'], ['1HZ75V', 'Volatility 75 (1s)'], ['1HZ100V', 'Volatility 100 (1s)'],
  ] },
  { label: 'Boom / Crash', options: [
    ['BOOM900', 'Boom 900'], ['CRASH600', 'Crash 600'], ['BOOM300N', 'Boom 300'],
    ['BOOM500', 'Boom 500'], ['BOOM1000', 'Boom 1000'], ['CRASH300N', 'Crash 300'],
    ['CRASH500', 'Crash 500'], ['CRASH1000', 'Crash 1000'],
  ] },
  { label: 'Step', options: [['stpRNG', 'Step Index']] },
  { label: 'Jump', options: [
    ['JD10', 'Jump 10'], ['JD25', 'Jump 25'], ['JD50', 'Jump 50'], ['JD75', 'Jump 75'], ['JD100', 'Jump 100'],
  ] },
];

// Formats "now" the way a <input type="datetime-local"> expects — local
// time, no timezone suffix — so the default is what the user actually sees
// on their clock, not a UTC time that looks wrong at a glance.
function nowForInput() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function NewTradePage() {
  const [form, setForm] = useState({
    symbol: 'frxEURUSD', direction: 'bull', entryPrice: '', entryTime: nowForInput(), slPrice: '', exitPrice: '', exitTime: '', notes: '',
  });
  const [status, setStatus] = useState(null);
  const [result, setResult] = useState(null);
  // { field, message } — which field the status line belongs to, so the
  // right field shows its own fetch progress/error rather than a shared one.
  const [priceStatus, setPriceStatus] = useState(null);
  const router = useRouter();
  // Tracks the last price we auto-filled into entryPrice, so a later
  // auto-fetch (on symbol change) only overwrites it if the user hasn't
  // typed their own value over it in the meantime. Exit price / stop loss
  // are only ever filled by an explicit button click, so they don't need
  // this protection — a click always means "overwrite".
  const lastAutoFilled = useRef(null);

  function statusFor(field) {
    return priceStatus && priceStatus.field === field ? priceStatus.message : null;
  }

  async function autoFillPrice(symbol) {
    setPriceStatus({ field: 'entryPrice', message: 'Fetching current price…' });
    const prevAutoFilled = lastAutoFilled.current;
    try {
      const price = await fetchCurrentPrice(symbol);
      setForm((f) => {
        const stillDefault = f.entryPrice === '' || Number(f.entryPrice) === prevAutoFilled;
        return stillDefault ? { ...f, entryPrice: String(price) } : f;
      });
      lastAutoFilled.current = price;
      setPriceStatus(null);
    } catch (err) {
      setPriceStatus({ field: 'entryPrice', message: `Couldn't auto-fetch a live price for ${symbol} (${err.message}) — enter it manually.` });
    }
  }

  // Used by Stop loss / Exit price's "Use live price" buttons — a direct
  // click always means overwrite, so no clobber-protection is needed here.
  async function fetchPriceInto(field) {
    setPriceStatus({ field, message: 'Fetching current price…' });
    try {
      const price = await fetchCurrentPrice(form.symbol);
      setForm((f) => ({ ...f, [field]: String(price) }));
      setPriceStatus(null);
    } catch (err) {
      setPriceStatus({ field, message: `Couldn't auto-fetch a live price for ${form.symbol} (${err.message}) — enter it manually.` });
    }
  }

  useEffect(() => {
    autoFillPrice(form.symbol);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          <label style={labelStyle}>Symbol</label>
          <select
            value={form.symbol}
            onChange={(e) => { const symbol = e.target.value; setForm((f) => ({ ...f, symbol })); autoFillPrice(symbol); }}
            required
            style={{ ...inputStyle, width: '100%' }}
          >
            {SYMBOL_GROUPS.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </optgroup>
            ))}
          </select>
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
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="number" step="any" value={form.entryPrice} onChange={set('entryPrice')} required style={{ ...inputStyle, flex: 1 }} />
            <button type="button" onClick={() => autoFillPrice(form.symbol)} style={smallButtonStyle}>Use live price</button>
          </div>
          {statusFor('entryPrice') && <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>{statusFor('entryPrice')}</div>}
        </div>
        <div>
          <label style={labelStyle}>Entry time</label>
          <input type="datetime-local" value={form.entryTime} onChange={set('entryTime')} required style={{ ...inputStyle, width: '100%' }} />
        </div>
        <div>
          <label style={labelStyle}>Stop loss</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="number" step="any" value={form.slPrice} onChange={set('slPrice')} required style={{ ...inputStyle, flex: 1 }} />
            <button type="button" onClick={() => fetchPriceInto('slPrice')} style={smallButtonStyle}>Use live price</button>
          </div>
          <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>
            {statusFor('slPrice') || 'Fills the current price as a starting point — move it to your actual stop level.'}
          </div>
        </div>
        <div>
          <label style={labelStyle}>Exit price (leave blank if still open)</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="number" step="any" value={form.exitPrice} onChange={set('exitPrice')} style={{ ...inputStyle, flex: 1 }} />
            <button type="button" onClick={() => fetchPriceInto('exitPrice')} style={smallButtonStyle}>Use live price</button>
          </div>
          {statusFor('exitPrice') && <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>{statusFor('exitPrice')}</div>}
        </div>
        <div>
          <label style={labelStyle}>Exit time</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="datetime-local" value={form.exitTime} onChange={set('exitTime')} style={{ ...inputStyle, flex: 1 }} />
            <button type="button" onClick={() => setForm((f) => ({ ...f, exitTime: nowForInput() }))} style={smallButtonStyle}>Set to now</button>
          </div>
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
