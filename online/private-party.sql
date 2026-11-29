-- Privileged routines in private schema; public invoker RPC wrappers.
create schema if not exists elementum_private;
revoke all on schema elementum_private from public,anon,authenticated;
grant usage on schema elementum_private to authenticated;
-- Elementum: vestíbulo privado, no simulación cooperativa.
-- Ejecutar después de online/schema.sql. Los correos y UUID de usuarios nunca se listan.
create table if not exists public.elementum_parties (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default (now()+interval '8 hours')
);
create table if not exists public.elementum_party_members (
  party_id uuid not null references public.elementum_parties(id) on delete cascade,
  user_id uuid primary key references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now()
);
create table if not exists public.elementum_party_invites (
  token_hash bytea primary key,
  party_id uuid not null references public.elementum_parties(id) on delete cascade,
  expires_at timestamptz not null default (now()+interval '15 minutes')
);
alter table public.elementum_parties enable row level security;
alter table public.elementum_party_members enable row level security;
alter table public.elementum_party_invites enable row level security;
revoke all on public.elementum_parties,public.elementum_party_members,public.elementum_party_invites from public,anon,authenticated;
-- No direct SELECT, no public groups. Access only through guarded RPC functions.
create or replace function elementum_private.elementum_party_status() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid := auth.uid(); p public.elementum_parties%rowtype;
begin
  if u is null then raise exception 'AUTH_REQUIRED'; end if;
  select a.* into p from public.elementum_parties a join public.elementum_party_members m on m.party_id=a.id where m.user_id=u and a.expires_at>now();
  if not found then return jsonb_build_object('in_party',false); end if;
  return jsonb_build_object('in_party',true,'host',p.host_id=u,'members',(select count(*) from public.elementum_party_members where party_id=p.id),'capacity',4,'expires_at',p.expires_at);
end $$;
create or replace function elementum_private.elementum_party_create() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); pid uuid;
begin
  if u is null then raise exception 'AUTH_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  delete from public.elementum_parties where expires_at<=now();
  if exists(select 1 from public.elementum_party_members where user_id=u) then raise exception 'ALREADY_IN_PARTY'; end if;
  insert into public.elementum_parties(host_id) values(u) returning id into pid;
  insert into public.elementum_party_members(party_id,user_id) values(pid,u);
  return elementum_private.elementum_party_status();
end $$;
create or replace function elementum_private.elementum_party_invite() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); p public.elementum_parties%rowtype; code text;
begin
  if u is null then raise exception 'AUTH_REQUIRED'; end if;
  select a.* into p from public.elementum_parties a join public.elementum_party_members m on m.party_id=a.id where m.user_id=u and a.host_id=u and a.expires_at>now() for update of a;
  if not found then raise exception 'HOST_REQUIRED'; end if;
  if (select count(*) from public.elementum_party_members where party_id=p.id)>=4 then raise exception 'PARTY_FULL'; end if;
  -- Solo un código pendiente por grupo: al generar otro se invalida el anterior.
  delete from public.elementum_party_invites where party_id=p.id;
  code:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  insert into public.elementum_party_invites(token_hash,party_id) values(sha256(convert_to(code,'UTF8')),p.id);
  return jsonb_build_object('code',code,'expires_in',900);
end $$;
create or replace function elementum_private.elementum_party_join(invite_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); h bytea; pid uuid; p public.elementum_parties%rowtype;
begin
  if u is null then raise exception 'AUTH_REQUIRED'; end if;
  if invite_code is null or invite_code !~ '^[0-9a-f]{64}$' then raise exception 'INVALID_INVITE'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  delete from public.elementum_parties where expires_at<=now();
  if exists(select 1 from public.elementum_party_members where user_id=u) then raise exception 'ALREADY_IN_PARTY'; end if;
  h:=sha256(convert_to(invite_code,'UTF8'));
  select party_id into pid from public.elementum_party_invites where token_hash=h and expires_at>now();
  if not found then raise exception 'INVALID_INVITE'; end if;
  select * into p from public.elementum_parties where id=pid and expires_at>now() for update;
  if not found then raise exception 'INVALID_INVITE'; end if;
  if (select count(*) from public.elementum_party_members where party_id=pid)>=4 then raise exception 'PARTY_FULL'; end if;
  delete from public.elementum_party_invites where token_hash=h and party_id=pid and expires_at>now();
  if not found then raise exception 'INVALID_INVITE'; end if;
  insert into public.elementum_party_members(party_id,user_id) values(pid,u);
  return elementum_private.elementum_party_status();
end $$;
create or replace function elementum_private.elementum_party_leave() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); p public.elementum_parties%rowtype;
begin
  if u is null then raise exception 'AUTH_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  select a.* into p from public.elementum_parties a join public.elementum_party_members m on m.party_id=a.id where m.user_id=u for update of a;
  if found then
    if p.host_id=u then delete from public.elementum_parties where id=p.id;
    else delete from public.elementum_party_members where user_id=u; end if;
  end if;
  return jsonb_build_object('in_party',false);
end $$;
revoke all on function elementum_private.elementum_party_status(),elementum_private.elementum_party_create(),elementum_private.elementum_party_invite(),elementum_private.elementum_party_join(text),elementum_private.elementum_party_leave() from public,anon,authenticated;
grant execute on function elementum_private.elementum_party_status(),elementum_private.elementum_party_create(),elementum_private.elementum_party_invite(),elementum_private.elementum_party_join(text),elementum_private.elementum_party_leave() to authenticated;

create index if not exists elementum_members_party_idx on public.elementum_party_members(party_id);
create index if not exists elementum_invites_party_idx on public.elementum_party_invites(party_id);
create index if not exists elementum_parties_host_idx on public.elementum_parties(host_id);
create or replace function public.elementum_party_status() returns jsonb language sql security invoker set search_path='' as $$ select elementum_private.elementum_party_status() $$;
revoke all on function public.elementum_party_status() from public,anon,authenticated;
grant execute on function public.elementum_party_status() to authenticated;
create or replace function public.elementum_party_create() returns jsonb language sql security invoker set search_path='' as $$ select elementum_private.elementum_party_create() $$;
revoke all on function public.elementum_party_create() from public,anon,authenticated;
grant execute on function public.elementum_party_create() to authenticated;
create or replace function public.elementum_party_invite() returns jsonb language sql security invoker set search_path='' as $$ select elementum_private.elementum_party_invite() $$;
revoke all on function public.elementum_party_invite() from public,anon,authenticated;
grant execute on function public.elementum_party_invite() to authenticated;
create or replace function public.elementum_party_join(invite_code text) returns jsonb language sql security invoker set search_path='' as $$ select elementum_private.elementum_party_join(invite_code) $$;
revoke all on function public.elementum_party_join(text) from public,anon,authenticated;
grant execute on function public.elementum_party_join(text) to authenticated;
create or replace function public.elementum_party_leave() returns jsonb language sql security invoker set search_path='' as $$ select elementum_private.elementum_party_leave() $$;
revoke all on function public.elementum_party_leave() from public,anon,authenticated;
grant execute on function public.elementum_party_leave() to authenticated;
