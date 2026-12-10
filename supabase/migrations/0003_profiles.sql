-- TIDAL: user profiles and profile pictures.
--
-- A profile belongs to a signed-in owner id:
--   "user:<supabase auth user id>"  (email + password accounts)
--   "wallet:<solana address>"       (wallet sign-in)
-- Usernames are required and unique regardless of letter case.
--
-- Run after 0001_init.sql and 0002_service_role_grants.sql. Safe to re-run.

create table if not exists profiles (
  owner text primary key,
  username text not null
    check (username ~ '^[a-z][a-z0-9_]{2,19}$'),
  display_name text check (char_length(display_name) <= 50),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Usernames are stored lowercase (enforced by the check above), so a plain
-- unique index makes them unique case-insensitively.
create unique index if not exists profiles_username_key on profiles (username);

alter table profiles enable row level security;

-- Same access model as the other tables: only the server (service role).
grant select, insert, update, delete on table public.profiles to service_role;

-- Public bucket for profile pictures. Files are written only by the server,
-- re-encoded to 256x256 WebP (metadata stripped), under random names.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
