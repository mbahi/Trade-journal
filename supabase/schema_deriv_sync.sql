-- Run this once in Supabase's SQL Editor, after schema.sql — adds Deriv
-- account linking and auto-sync support. Purely additive: existing rows
-- and the manual-entry flow in app/trades/new are untouched.

create table if not exists public.deriv_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  loginid text not null,
  currency text not null,
  is_virtual boolean not null default false,
  -- Encrypted application-side (AES-256-GCM, see lib/crypto/tokenCipher.js)
  -- before it ever reaches the database — never stored as a usable token,
  -- and the decryption key lives only in this app's server environment,
  -- never in Supabase or the browser.
  encrypted_token text not null,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, loginid)
);

create index if not exists deriv_accounts_user_id_idx on public.deriv_accounts(user_id);

alter table public.deriv_accounts enable row level security;

create policy "Users can view their own deriv accounts"
  on public.deriv_accounts for select
  using (auth.uid() = user_id);

create policy "Users can insert their own deriv accounts"
  on public.deriv_accounts for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own deriv accounts"
  on public.deriv_accounts for update
  using (auth.uid() = user_id);

create policy "Users can delete their own deriv accounts"
  on public.deriv_accounts for delete
  using (auth.uid() = user_id);

-- Links a synced trade back to the Deriv contract it came from, so
-- re-running a sync updates the same row instead of duplicating it.
-- Postgres unique constraints treat every NULL as distinct from every
-- other NULL, so manually-logged trades (deriv_contract_id left null)
-- never collide with each other or with synced ones.
alter table public.trades add column if not exists deriv_contract_id bigint;
alter table public.trades add column if not exists source text not null default 'manual' check (source in ('manual', 'deriv_sync'));
alter table public.trades add constraint trades_user_contract_unique unique (user_id, deriv_contract_id);

-- A synced Multiplier contract's stop-loss is sometimes recorded as a
-- currency amount rather than a price level (see lib/deriv/syncAccount.js)
-- — when it can't be resolved to a price, sl_price is left null rather
-- than guessed, so this can no longer be a blanket required field.
alter table public.trades alter column sl_price drop not null;
