# Setup

This needs a free Supabase project (handles user accounts and the
database) — nothing else to install or pay for to get a working v1.

## 1. Create the Supabase project

1. Go to https://supabase.com, sign up (free tier is enough), and create
   a new project.
2. In the project dashboard, go to **Project Settings → API**. Copy the
   **Project URL** and the **anon public** key.
3. Create `.env.local` in this repo (copy `.env.local.example`) and paste
   them in:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```

## 2. Create the database table

1. In the Supabase dashboard, go to **SQL Editor**.
2. Paste the contents of `supabase/schema.sql` and run it. This creates
   the `trades` table and locks it down with Row Level Security, so every
   user only ever sees their own trades — enforced by the database
   itself, not just the app.

## 3. Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000, sign up with an email/password, and log a
trade. Classification runs automatically against Deriv's free historical
data (no API key needed) — if the symbol isn't a real Deriv code (see
examples in the trade form), classification will just come back empty
rather than erroring out.

## Known follow-up

`npm audit` flags a moderate/high PostCSS advisory (build-time CSS
processing — we don't accept any user-submitted CSS, so there's no real
attack surface here yet) that's only fully fixed by Next.js 16, a
breaking major-version bump. Deferred for now rather than risk
destabilizing a freshly-scaffolded skeleton; worth revisiting before any
real deployment.

## What's real vs. what's a placeholder right now

- **Real and tested:** the pattern-detection logic (`lib/patterns/`) is
  ported directly from Dochian_Trend, where it's already been verified
  with extraction tests against synthetic data.
- **Functional once you add credentials:** auth, the trades table, the
  dashboard, and the classify-and-save flow — all wired up, just needs a
  Supabase project to point at.
- **Not built yet:** anything beyond logging + auto-tagging + the basic
  per-tag stats table — editing/deleting trades, charts, CSV export,
  non-Deriv data sources. Treat this as a working v1 skeleton, not a
  finished product.
