import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabaseServer.js';

// Same honesty principle Dochian_Trend's backtest stats use: a win rate
// from a handful of trades is noise, not evidence — say so plainly
// rather than let a flattering-looking percentage stand unqualified.
const MIN_TRUSTWORTHY_N = 20;

function summarize(trades) {
  const closed = trades.filter((t) => t.result !== 'open' && t.r_multiple != null);
  const n = closed.length;
  const wins = closed.filter((t) => t.r_multiple > 0).length;
  const totalR = closed.reduce((s, t) => s + t.r_multiple, 0);
  return { n, winRate: n ? (wins / n) * 100 : 0, avgR: n ? totalR / n : 0 };
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: trades, error } = await supabase
    .from('trades')
    .select('*')
    .order('entry_time', { ascending: false });

  const byTag = {};
  for (const t of (trades || [])) {
    const tags = (t.tags && t.tags.length) ? t.tags.map((x) => x.label) : ['Other'];
    for (const tag of tags) { (byTag[tag] ||= []).push(t); }
  }
  const overall = summarize(trades || []);

  return (
    <div style={{ maxWidth: 720, margin: '40px auto', padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 20 }}>Dashboard</h1>
        <div style={{ display: 'flex', gap: 16 }}>
          <Link href="/settings" style={{ color: '#4f7cff' }}>Settings</Link>
          <Link href="/trades/new" style={{ color: '#4f7cff' }}>+ Log a trade</Link>
        </div>
      </div>

      {error && <p style={{ color: '#e37373' }}>Error loading trades: {error.message}</p>}
      {!error && !trades?.length && (
        <p style={{ color: '#9aa1ac' }}>No trades logged yet — <Link href="/trades/new" style={{ color: '#4f7cff' }}>log your first one</Link>.</p>
      )}

      {trades?.length > 0 && (
        <>
          <Stat label="Overall" s={overall} />
          <h2 style={{ fontSize: 14, color: '#9aa1ac', marginTop: 24, marginBottom: 8 }}>By pattern tag</h2>
          {Object.entries(byTag).map(([tag, ts]) => (
            <Stat key={tag} label={tag} s={summarize(ts)} />
          ))}

          <h2 style={{ fontSize: 14, color: '#9aa1ac', marginTop: 24, marginBottom: 8 }}>Recent trades</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: '#9aa1ac' }}>
                <th style={{ padding: '4px 8px' }}>Symbol</th>
                <th style={{ padding: '4px 8px' }}>Dir</th>
                <th style={{ padding: '4px 8px' }}>Tags</th>
                <th style={{ padding: '4px 8px' }}>R</th>
                <th style={{ padding: '4px 8px' }}>Result</th>
              </tr>
            </thead>
            <tbody>
              {trades.map((t) => (
                <tr key={t.id} style={{ borderTop: '1px solid #262a33' }}>
                  <td style={{ padding: '6px 8px' }}>{t.symbol}</td>
                  <td style={{ padding: '6px 8px' }}>{t.direction === 'bull' ? 'Bull' : 'Bear'}</td>
                  <td style={{ padding: '6px 8px' }}>{(t.tags || []).map((x) => x.label).join(', ') || 'Other'}</td>
                  <td style={{ padding: '6px 8px' }}>{t.r_multiple != null ? t.r_multiple.toFixed(2) : '—'}</td>
                  <td style={{ padding: '6px 8px' }}>{t.result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

function Stat({ label, s }) {
  const trustworthy = s.n >= MIN_TRUSTWORTHY_N;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #262a33' }}>
      <span>{label}</span>
      <span style={{ color: trustworthy ? '#e6e8eb' : '#6b7280' }}>
        {s.n} trades · {s.winRate.toFixed(0)}% win · {s.avgR >= 0 ? '+' : ''}{s.avgR.toFixed(2)}R avg
        {!trustworthy && s.n > 0 && ' (too few to trust yet)'}
      </span>
    </div>
  );
}
