begin;
create table if not exists elementum_private.coop_poses (
 party_id uuid not null references public.elementum_parties(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 pose jsonb not null, updated_at timestamptz not null default now(), primary key(party_id,user_id)
);
create table if not exists elementum_private.coop_world (
 party_id uuid primary key references public.elementum_parties(id) on delete cascade,
 state jsonb not null, updated_at timestamptz not null default now()
);
alter table elementum_private.coop_poses enable row level security;
alter table elementum_private.coop_world enable row level security;
revoke all on elementum_private.coop_poses,elementum_private.coop_world from public,anon,authenticated;
create or replace function elementum_private.coop_sync(pose_data jsonb,world_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); pid uuid; h uuid; w jsonb; peers jsonb; ts timestamptz:=clock_timestamp();
begin
 if u is null then raise exception 'AUTH_REQUIRED'; end if;
 select p.id,p.host_id into pid,h from public.elementum_parties p join public.elementum_party_members m on m.party_id=p.id where m.user_id=u and p.expires_at>now() for key share of p;
 if not found then return jsonb_build_object('in_party',false); end if;
 if pose_data is null or jsonb_typeof(pose_data)<>'object' or octet_length(pose_data::text)>16000 then raise exception 'INVALID_POSE'; end if;
 if world_data is not null and (h<>u or jsonb_typeof(world_data)<>'object' or octet_length(world_data::text)>196608) then raise exception 'INVALID_WORLD'; end if;
 insert into elementum_private.coop_poses(party_id,user_id,pose,updated_at) values(pid,u,pose_data,ts)
 on conflict(party_id,user_id) do update set pose=excluded.pose,updated_at=excluded.updated_at
 where elementum_private.coop_poses.updated_at<ts-interval '100 milliseconds';
 if h=u and world_data is not null then
 insert into elementum_private.coop_world(party_id,state,updated_at) values(pid,world_data,ts)
 on conflict(party_id) do update set state=excluded.state,updated_at=excluded.updated_at
 where elementum_private.coop_world.updated_at<ts-interval '100 milliseconds';
 end if;
 select state into w from elementum_private.coop_world where party_id=pid and updated_at>ts-interval '8 seconds';
 select coalesce(jsonb_agg(jsonb_build_object('id',s.user_id,'pose',s.pose,'host',s.user_id=h)),'[]'::jsonb) into peers
 from elementum_private.coop_poses s join public.elementum_party_members m on m.party_id=s.party_id and m.user_id=s.user_id
 where s.party_id=pid and s.updated_at>ts-interval '8 seconds' and s.user_id<>u;
 return jsonb_build_object('in_party',true,'party_id',pid,'host',h=u,'peers',peers,'world',w);
end $$;
revoke all on function elementum_private.coop_sync(jsonb,jsonb) from public,anon;
grant execute on function elementum_private.coop_sync(jsonb,jsonb) to authenticated;
create or replace function public.elementum_coop_sync(pose_data jsonb,world_data jsonb default null) returns jsonb language sql security invoker set search_path='' as $$select elementum_private.coop_sync(pose_data,world_data)$$;
revoke all on function public.elementum_coop_sync(jsonb,jsonb) from public,anon;
grant execute on function public.elementum_coop_sync(jsonb,jsonb) to authenticated;
commit;