// Server-side Supabase client (API routes, server components) — reads
// the signed-in user's session from cookies so Row Level Security (see
// supabase/schema.sql) scopes every query to that user automatically.
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a Server Component that can't set cookies — the
            // middleware below refreshes the session instead, so this is
            // safe to ignore here.
          }
        },
      },
    }
  );
}
