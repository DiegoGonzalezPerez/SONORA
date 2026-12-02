create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) > 0),
  description text not null default '',
  item_ids text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists playlists_user_id_created_at_idx
  on public.playlists (user_id, created_at desc);

alter table public.playlists enable row level security;

grant select, insert, update, delete
  on table public.playlists
  to authenticated;

drop policy if exists "Users can read their own playlists" on public.playlists;
create policy "Users can read their own playlists"
  on public.playlists
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own playlists" on public.playlists;
create policy "Users can create their own playlists"
  on public.playlists
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own playlists" on public.playlists;
create policy "Users can update their own playlists"
  on public.playlists
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own playlists" on public.playlists;
create policy "Users can delete their own playlists"
  on public.playlists
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
