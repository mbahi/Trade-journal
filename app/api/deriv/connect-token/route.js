// POST { token }: an alternative to the OAuth browser-redirect flow
// (app/api/deriv/connect) for connecting a Deriv account — the user
// pastes a personal API token generated directly in their own Deriv
// account (Settings > API token), avoiding any browser redirect through
// Deriv's oauth/auth domains entirely. The token is validated by calling
// Deriv's `authorize` endpoint, which hands back the account it belongs
// to (loginid, currency, is_virtual) — the user never has to type those
// themselves, and can't accidentally connect to the wrong account.
import { NextResponse } from 'next/server';
import { createClient } from '../../../../lib/supabaseServer.js';
import { encryptToken } from '../../../../lib/crypto/tokenCipher.js';
import { fetchAuthorizedAccount, probeDerivHosts } from '../../../../lib/deriv/derivApi.js';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });

  const { token } = await request.json();
  if (!token) return NextResponse.json({ error: 'token is required' }, { status: 400 });

  let account;
  try {
    account = await fetchAuthorizedAccount(token.trim());
  } catch (e) {
    // The WebSocket 'error' event carries no diagnostic detail by spec,
    // so on failure, also probe both candidate hosts over plain HTTPS
    // (which does expose real network errors) to see which, if any, this
    // server can actually reach at all.
    const probe = await probeDerivHosts().catch((probeErr) => ({ probeFailed: probeErr.message }));
    return NextResponse.json({ error: `Deriv rejected this token: ${e.message}`, probe }, { status: 400 });
  }

  const { error } = await supabase.from('deriv_accounts').upsert({
    user_id: user.id,
    loginid: account.loginid,
    currency: account.currency,
    is_virtual: !!account.is_virtual,
    encrypted_token: encryptToken(token.trim()),
  }, { onConflict: 'user_id,loginid' });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, loginid: account.loginid, currency: account.currency, is_virtual: !!account.is_virtual });
}
