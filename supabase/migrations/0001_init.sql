-- TIDAL database schema (Supabase / PostgreSQL)
-- Apply with: supabase db push   (or paste into the Supabase SQL editor)
--
-- Access model: the Next.js server uses the service-role key and scopes
-- every query by `owner` (an id from TIDAL's signed session cookie:
-- "anon:<uuid>" or "wallet:<solana pubkey>" after a signed-message login).
-- RLS is enabled with NO public policies, so the anon key cannot read or
-- write anything; only the server can.

create extension if not exists "pgcrypto";

create table if not exists watchlist (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  kind text not null check (kind in ('coin','token','pool','category','underlying')),
  ref text not null,
  network text,
  label text not null,
  note text,
  created_at timestamptz not null default now(),
  unique (owner, kind, ref)
);
create index if not exists watchlist_owner_idx on watchlist (owner);

create table if not exists monitor_rules (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  name text not null,
  kind text not null,
  ref text not null,
  network text,
  label text not null,
  metric text not null,
  op text not null check (op in ('gt','lt','abs_gt')),
  threshold double precision not null,
  enabled boolean not null default true,
  cooldown_minutes integer not null default 60,
  last_triggered_at timestamptz,
  last_checked_at timestamptz,
  last_value double precision,
  created_at timestamptz not null default now()
);
create index if not exists monitor_rules_owner_idx on monitor_rules (owner);
create index if not exists monitor_rules_enabled_idx on monitor_rules (enabled);

create table if not exists alerts (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  rule_id uuid references monitor_rules(id) on delete set null,
  title text not null,
  message text not null,
  value double precision,
  threshold double precision not null,
  severity text not null check (severity in ('low','medium','high')),
  source text not null,
  triggered_at timestamptz not null default now(),
  read boolean not null default false
);
create index if not exists alerts_owner_idx on alerts (owner, triggered_at desc);

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  type text not null,
  title text not null,
  subject text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists reports_owner_idx on reports (owner, created_at desc);

create table if not exists investigations (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  type text not null,
  subject text not null,
  href text not null,
  created_at timestamptz not null default now()
);
create index if not exists investigations_owner_idx on investigations (owner, created_at desc);

-- TIDAL's own time series (e.g. aggregate open interest / funding snapshots),
-- used for historical comparisons that CoinGecko does not provide directly.
create table if not exists snapshots (
  id bigserial primary key,
  kind text not null,
  ref text not null,
  data jsonb not null,
  captured_at timestamptz not null default now()
);
create index if not exists snapshots_lookup_idx on snapshots (kind, ref, captured_at desc);

create table if not exists preferences (
  owner text primary key,
  prefs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table watchlist enable row level security;
alter table monitor_rules enable row level security;
alter table alerts enable row level security;
alter table reports enable row level security;
alter table investigations enable row level security;
alter table snapshots enable row level security;
alter table preferences enable row level security;
