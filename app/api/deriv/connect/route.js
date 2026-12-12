// POST: called by app/auth/deriv/callback after the OAuth redirect hands
// back a loginid/token/currency triple. Encrypts the token before it ever
// reaches Supabase (see lib/crypto/tokenCipher.js) and upserts it, so
// re-connecting the same Deriv account just rotates its stored token.
import { NextResponse } from 'next/server';
import { createClient } from '../../../../lib/supabaseServer.js';
import { encryptToken } from '../../../../lib/crypto/tokenCipher.js';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });

  const { loginid, token, currency } = await request.json();
  if (!loginid || !token || !currency) {
    return NextResponse.json({ error: 'loginid, token and currency are required' }, { status: 400 });
  }

  const { error } = await supabase.from('deriv_accounts').upsert({
    user_id: user.id,
    loginid,
    currency,
    is_virtual: loginid.startsWith('VRTC'),
    encrypted_token: encryptToken(token),
  }, { onConflict: 'user_id,loginid' });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
