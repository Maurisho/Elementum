-- Elementum 0.14: independent solo-alpha saves, never import into authoritative co-op.
begin;
create table if not exists public.elementum_solo_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 131072),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
alter table public.elementum_solo_saves enable row level security;
revoke all on public.elementum_solo_saves from anon, authenticated;
grant select, insert, update on public.elementum_solo_saves to authenticated;
drop policy if exists own_read on public.elementum_solo_saves;
drop policy if exists own_insert on public.elementum_solo_saves;
drop policy if exists own_update on public.elementum_solo_saves;
create policy own_read on public.elementum_solo_saves for select to authenticated using ((select auth.uid()) = user_id);
create policy own_insert on public.elementum_solo_saves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy own_update on public.elementum_solo_saves for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
commit;
