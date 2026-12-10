-- TIDAL: table privileges for the server role.
--
-- Newer Supabase projects do not automatically grant the API roles access to
-- tables created in the public schema. TIDAL's server uses the service-role
-- (secret) key, so it needs explicit privileges on its own tables.
--
-- Deliberately NOT granted to `anon` or `authenticated`: the browser-facing
-- keys must not be able to read or write TIDAL data (RLS stays enabled with
-- no public policies as a second layer).
--
-- Safe to run more than once.

grant usage on schema public to service_role;

grant select, insert, update, delete on table
  public.watchlist,
  public.monitor_rules,
  public.alerts,
  public.reports,
  public.investigations,
  public.snapshots,
  public.preferences
to service_role;

-- snapshots.id is a bigserial
grant usage, select on sequence public.snapshots_id_seq to service_role;
