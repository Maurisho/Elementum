-- Run AFTER schema.sql. All party access is through authenticated RPCs.
begin;
create table if not exists public.elementum_parties (
 id uuid primary key default gen_random_uuid(),
 host_id uuid not null unique references auth.users(id) on delete cascade
);
create table if not exists public.elementum_party_members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 party_id uuid not null references public.elementum_parties(id) on delete cascade
);
create table if not exists public.elementum_invites (
 token uuid primary key default gen_random_uuid(),
 party_id uuid not null unique references public.elementum_parties(id) on delete cascade,
 expires_at timestamptz not null
);
alter table public.elementum_parties enable row level security;
alter table public.elementum_party_members enable row level security;
alter table public.elementum_invites enable row level security;
revoke all on public.elementum_parties, public.elementum_party_members, public.elementum_invites from public, anon, authenticated;
-- A small alpha uses one transaction lock for membership mutations. Prevents
-- concurrent joins from exceeding four or consuming a token twice.
create or replace function public.elementum_party_status() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); p uuid; h uuid; n integer;
begin
 if u is null then raise exception 'Autenticación necesaria'; end if;
 select m.party_id into p from public.elementum_party_members m where m.user_id=u;
 if p is null then return jsonb_build_object('joined',false); end if;
 select host_id into h from public.elementum_parties where id=p;
 select count(*) into n from public.elementum_party_members where party_id=p;
 return jsonb_build_object('joined',true,'host',h=u,'count',n,'limit',4);
end $$;
create or replace function public.elementum_party_create() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); p uuid;
begin
 if u is null then raise exception 'Autenticación necesaria'; end if;
 perform pg_catalog.pg_advisory_xact_lock(81001234);
 if exists(select 1 from public.elementum_party_members where user_id=u) then raise exception 'Ya estás en un grupo'; end if;
 insert into public.elementum_parties(host_id) values(u) returning id into p;
 insert into public.elementum_party_members(user_id,party_id) values(u,p);
 return public.elementum_party_status();
end $$;
create or replace function public.elementum_party_invite() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); p uuid; t uuid; expiry timestamptz := now()+interval '15 minutes';
begin
 if u is null then raise exception 'Autenticación necesaria'; end if;
 perform pg_catalog.pg_advisory_xact_lock(81001234);
 select id into p from public.elementum_parties where host_id=u;
 if p is null then raise exception 'Solo el anfitrión puede invitar'; end if;
 if (select count(*) from public.elementum_party_members where party_id=p)>=4 then raise exception 'Grupo completo'; end if;
 delete from public.elementum_invites where party_id=p;
 insert into public.elementum_invites(party_id,expires_at) values(p,expiry) returning token into t;
 return jsonb_build_object('code',t,'expires_at',expiry);
end $$;
create or replace function public.elementum_party_join(invite_code uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); p uuid;
begin
 if u is null then raise exception 'Autenticación necesaria'; end if;
 perform pg_catalog.pg_advisory_xact_lock(81001234);
 if exists(select 1 from public.elementum_party_members where user_id=u) then raise exception 'Abandoná tu grupo antes de unirte a otro'; end if;
 select party_id into p from public.elementum_invites where token=invite_code and expires_at>now();
 if p is null then raise exception 'Invitación inválida o vencida'; end if;
 if (select count(*) from public.elementum_party_members where party_id=p)>=4 then raise exception 'Grupo completo'; end if;
 insert into public.elementum_party_members(user_id,party_id) values(u,p);
 delete from public.elementum_invites where token=invite_code;
 return public.elementum_party_status();
end $$;
create or replace function public.elementum_party_leave() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
 if u is null then raise exception 'Autenticación necesaria'; end if;
 perform pg_catalog.pg_advisory_xact_lock(81001234);
 delete from public.elementum_parties where host_id=u;
 delete from public.elementum_party_members where user_id=u;
 return public.elementum_party_status();
end $$;
revoke all on function public.elementum_party_status(),public.elementum_party_create(),public.elementum_party_invite(),public.elementum_party_join(uuid),public.elementum_party_leave() from public,anon,authenticated;
grant execute on function public.elementum_party_status(),public.elementum_party_create(),public.elementum_party_invite(),public.elementum_party_join(uuid),public.elementum_party_leave() to authenticated;
commit;
