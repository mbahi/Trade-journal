-- Run this once in your Supabase project's SQL Editor (see SETUP.md).
-- auth.users is managed by Supabase Auth already — this just adds the
-- trades table and locks it down so each signed-in user only ever sees
-- their own rows, enforced at the database level (not just in app code).

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  direction text not null check (direction in ('bull', 'bear')),
  entry_price numeric not null,
  entry_time timestamptz not null,
  sl_price numeric not null,
  exit_price numeric,
  exit_time timestamptz,
  result text check (result in ('win', 'loss', 'breakeven', 'open')),
  r_multiple numeric,
  notes text,
  tags jsonb not null default '[]'::jsonb,       -- auto-detected pattern tags from classifyTrade
  classify_checked jsonb not null default '[]'::jsonb,
  classify_skipped jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists trades_user_id_idx on public.trades(user_id);

alter table public.trades enable row level security;

create policy "Users can view their own trades"
  on public.trades for select
  using (auth.uid() = user_id);

create policy "Users can insert their own trades"
  on public.trades for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own trades"
  on public.trades for update
  using (auth.uid() = user_id);

create policy "Users can delete their own trades"
  on public.trades for delete
  using (auth.uid() = user_id);
