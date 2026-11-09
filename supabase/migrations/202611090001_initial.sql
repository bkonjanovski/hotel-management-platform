create extension if not exists pgcrypto;

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 email text not null, display_name text not null default '',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.properties (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users(id),
 name text not null check(length(name) between 1 and 120), address text not null default '',
 timezone text not null default 'Europe/Skopje', currency text not null default 'EUR' check(currency ~ '^[A-Z]{3}$'),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.properties(owner_id);
create table public.units (
 id uuid primary key default gen_random_uuid(), property_id uuid not null references public.properties(id),
 name text not null, description text not null default '', capacity integer not null default 2 check(capacity between 1 and 100),
 active boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(id, property_id)
);
create index on public.units(property_id);
create table public.channel_connections (
 id uuid primary key default gen_random_uuid(), property_id uuid not null references public.properties(id),
 unit_id uuid not null, channel text not null check(channel in ('airbnb','booking_com')),
 connection_type text not null default 'ical' check(connection_type='ical'), external_listing_id text not null default '',
 calendar_import_url text not null check(calendar_import_url like 'https://%'), sync_enabled boolean not null default true,
 last_synced_at timestamptz, sync_status text not null default 'never' check(sync_status in ('never','running','success','error')),
 last_error text, lease_token uuid, lease_until timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(unit_id,property_id) references public.units(id,property_id), unique(id,unit_id,property_id), unique(unit_id,channel,external_listing_id)
);
create index on public.channel_connections(property_id);
create table public.reservations (
 id uuid primary key default gen_random_uuid(), property_id uuid not null references public.properties(id), unit_id uuid not null,
 guest_name text, guest_email text, guest_phone text, check_in date not null, check_out date not null,
 status text not null default 'confirmed' check(status in ('pending','confirmed','cancelled','external_block')),
 source text not null default 'direct' check(source in ('direct','airbnb','booking_com')),
 channel_connection_id uuid, external_reservation_id text, total_price numeric(12,2) check(total_price>=0),
 currency text not null default 'EUR' check(currency ~ '^[A-Z]{3}$'), notes text not null default '',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(check_out>check_in),
 check((source='direct' and channel_connection_id is null and status <> 'external_block') or (source<>'direct' and channel_connection_id is not null)),
 foreign key(unit_id,property_id) references public.units(id,property_id),
 foreign key(channel_connection_id,unit_id,property_id) references public.channel_connections(id,unit_id,property_id),
 unique(channel_connection_id,external_reservation_id)
);
create index on public.reservations(unit_id,check_in,check_out) where status<>'cancelled';
create index on public.reservations(property_id);
create table public.availability_blocks (
 id uuid primary key default gen_random_uuid(), property_id uuid not null references public.properties(id), unit_id uuid not null,
 start_date date not null, end_date date not null, reason text not null default '',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(end_date>start_date), foreign key(unit_id,property_id) references public.units(id,property_id)
);
create index on public.availability_blocks(unit_id,start_date,end_date);
create table public.external_calendar_events (
 id uuid primary key default gen_random_uuid(), channel_connection_id uuid not null references public.channel_connections(id),
 external_uid text not null, reservation_id uuid references public.reservations(id), event_type text not null check(event_type in ('block','cancelled','removed')),
 check_in date not null, check_out date not null, event_hash text not null, last_seen_at timestamptz not null default now(),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(check_out>check_in), unique(channel_connection_id,external_uid)
);
create table public.sync_runs (
 id uuid primary key default gen_random_uuid(), channel_connection_id uuid not null references public.channel_connections(id),
 started_at timestamptz not null default now(), completed_at timestamptz, status text not null default 'running' check(status in ('running','success','error')),
 imported_count integer not null default 0, updated_count integer not null default 0, removed_count integer not null default 0,
 conflict_count integer not null default 0, error_message text
);
create index on public.sync_runs(channel_connection_id,started_at desc);
create table public.unit_feed_tokens (
 unit_id uuid primary key references public.units(id), token_hash text not null unique, created_at timestamptz not null default now()
);

create function public.owns_property(pid uuid) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from properties where id=pid and owner_id=auth.uid());
$$;
create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
do $$ declare t text; begin
 foreach t in array array['profiles','properties','units','reservations','channel_connections','external_calendar_events','availability_blocks'] loop
 execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()',t);
 end loop;
end $$;
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into profiles(id,email,display_name) values(new.id,coalesce(new.email,''),coalesce(new.raw_user_meta_data->>'display_name','')); return new; end $$;
create trigger new_auth_user after insert on auth.users for each row execute function public.handle_new_user();

-- Serialize all inventory writers on the physical unit. Imported conflicts are allowed;
-- direct reservations and manual blocks must pass the availability check after the lock.
create function public.guard_inventory() returns trigger language plpgsql set search_path=public as $$
declare s date; e date;
begin
 if tg_op='UPDATE' and (new.unit_id<>old.unit_id or new.property_id<>old.property_id) then
   raise exception 'Inventory cannot be moved between units';
 end if;
 perform 1 from units where id=new.unit_id for update;
 if tg_table_name='reservations' then
   if new.source<>'direct' or new.status='cancelled' then return new; end if;
   s=new.check_in; e=new.check_out;
 else s=new.start_date; e=new.end_date; end if;
 if not exists(select 1 from units where id=new.unit_id and active) then raise exception 'Unit is inactive'; end if;
 if exists(select 1 from reservations r where r.unit_id=new.unit_id and r.status<>'cancelled'
   and r.check_in<e and r.check_out>s and (tg_table_name<>'reservations' or r.id<>new.id))
 or exists(select 1 from availability_blocks b where b.unit_id=new.unit_id and b.start_date<e and b.end_date>s
   and (tg_table_name<>'availability_blocks' or b.id<>new.id)) then
   raise exception 'Dates overlap existing unavailable inventory' using errcode='23P01';
 end if;
 return new;
end $$;
create trigger guard_reservation before insert or update on public.reservations for each row execute function public.guard_inventory();
create trigger guard_block before insert or update on public.availability_blocks for each row execute function public.guard_inventory();

alter table public.profiles enable row level security;
create policy own_profile on public.profiles for select to authenticated using(id=auth.uid());
create policy edit_profile on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
alter table public.properties enable row level security;
create policy own_properties on public.properties for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
do $$ declare t text; begin
 foreach t in array array['units','availability_blocks'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('create policy tenant on public.%I for all to authenticated using(public.owns_property(property_id)) with check(public.owns_property(property_id))',t);
 end loop;
end $$;
alter table public.reservations enable row level security;
create policy read_reservations on public.reservations for select to authenticated using(public.owns_property(property_id));
create policy insert_direct on public.reservations for insert to authenticated with check(public.owns_property(property_id) and source='direct');
create policy update_direct on public.reservations for update to authenticated using(public.owns_property(property_id) and source='direct') with check(public.owns_property(property_id) and source='direct');
alter table public.channel_connections enable row level security;
create policy read_connections on public.channel_connections for select to authenticated using(public.owns_property(property_id));
create policy insert_connections on public.channel_connections for insert to authenticated with check(public.owns_property(property_id));
create policy update_connections on public.channel_connections for update to authenticated using(public.owns_property(property_id)) with check(public.owns_property(property_id));
do $$ declare t text; begin
 foreach t in array array['external_calendar_events','sync_runs'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('create policy read_owned on public.%I for select to authenticated using(exists(select 1 from public.channel_connections c where c.id=channel_connection_id and public.owns_property(c.property_id)))',t);
 end loop;
end $$;
alter table public.unit_feed_tokens enable row level security;
-- Secrets and synchronization bookkeeping are inaccessible through table grants.
revoke all on public.channel_connections,public.external_calendar_events,public.sync_runs,public.unit_feed_tokens from anon,authenticated;
grant select(id,property_id,unit_id,channel,connection_type,external_listing_id,sync_enabled,last_synced_at,sync_status,last_error,created_at,updated_at) on public.channel_connections to authenticated;
grant insert(property_id,unit_id,channel,external_listing_id,calendar_import_url), update(calendar_import_url,sync_enabled,external_listing_id) on public.channel_connections to authenticated;
grant select on public.external_calendar_events,public.sync_runs to authenticated;
grant select,insert,update,delete on public.properties,public.units,public.availability_blocks to authenticated;
grant select,insert,update on public.reservations to authenticated;
grant select,update on public.profiles to authenticated;

create view public.inventory_conflicts with(security_invoker=true) as
 select a.property_id,a.unit_id,a.id as reservation_id,b.id as other_id,'reservation'::text as kind
 from public.reservations a join public.reservations b on a.unit_id=b.unit_id and a.id<b.id
 and a.check_in<b.check_out and a.check_out>b.check_in
 where a.status<>'cancelled' and b.status<>'cancelled'
 union all
 select a.property_id,a.unit_id,a.id,b.id,'block' from public.reservations a join public.availability_blocks b
 on a.unit_id=b.unit_id and a.check_in<b.end_date and a.check_out>b.start_date where a.status<>'cancelled';
grant select on public.inventory_conflicts to authenticated;

create function public.begin_sync(cid uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare c channel_connections; rid uuid; token uuid=gen_random_uuid();
begin
 select * into c from channel_connections where id=cid for update;
 if not found or not owns_property(c.property_id) then raise exception 'Connection not found'; end if;
 if not c.sync_enabled then raise exception 'Connection is disabled'; end if;
 if c.lease_until>now() then raise exception 'Synchronization already running'; end if;
 update sync_runs set status='error',completed_at=now(),error_message='Previous synchronization timed out' where channel_connection_id=cid and status='running';
 insert into sync_runs(channel_connection_id) values(cid) returning id into rid;
 update channel_connections set lease_token=token,lease_until=now()+interval '5 minutes',sync_status='running',last_error=null where id=cid;
 return jsonb_build_object('token',token,'run_id',rid,'url',c.calendar_import_url,'channel',c.channel);
end $$;

create function public.finish_sync(cid uuid, token uuid, rid uuid, events jsonb, failed boolean default false)
returns void language plpgsql security definer set search_path=public as $$
declare c channel_connections; ev jsonb; old_event external_calendar_events; res_id uuid; n integer=0; u integer=0; d integer=0; conflicts integer=0;
begin
 select * into c from channel_connections where id=cid for update;
 if not found or not owns_property(c.property_id) then raise exception 'Connection not found'; end if;
 if c.lease_token is distinct from token or c.lease_until<now() or not exists(select 1 from sync_runs where id=rid and channel_connection_id=cid and status='running') then raise exception 'Expired synchronization lease'; end if;
 if failed then
   update sync_runs set status='error',completed_at=now(),error_message='Calendar import failed; existing availability retained' where id=rid;
   update channel_connections set sync_status='error',last_error='Calendar import failed; check the feed URL and retry',lease_token=null,lease_until=null where id=cid;
   return;
 end if;
 if jsonb_typeof(events)<>'array' or jsonb_array_length(events)>5000 then raise exception 'Invalid calendar batch'; end if;
 if exists(select 1 from jsonb_array_elements(events) x group by x->>'uid' having count(*)>1) then raise exception 'Duplicate event UID'; end if;
 perform 1 from units where id=c.unit_id for update;
 for ev in select * from jsonb_array_elements(events) loop
   if coalesce(length(ev->>'uid'),0)=0 or coalesce(length(ev->>'hash'),0)=0 or (ev->>'end')::date<=(ev->>'start')::date or ev->>'start' is null or ev->>'end' is null then raise exception 'Invalid calendar event'; end if;
   select * into old_event from external_calendar_events where channel_connection_id=cid and external_uid=ev->>'uid';
   res_id=old_event.reservation_id;
   if res_id is null then
     insert into reservations(property_id,unit_id,source,channel_connection_id,external_reservation_id,check_in,check_out,status,currency)
     values(c.property_id,c.unit_id,c.channel,cid,ev->>'uid',(ev->>'start')::date,(ev->>'end')::date,
       case when ev->>'cancelled'='true' then 'cancelled' else 'external_block' end,(select currency from properties where id=c.property_id)) returning id into res_id;
     n=n+1;
   else
     if old_event.event_hash<>ev->>'hash' or old_event.event_type='removed' then u=u+1; end if;
     update reservations set check_in=(ev->>'start')::date,check_out=(ev->>'end')::date,
       status=case when ev->>'cancelled'='true' then 'cancelled' else 'external_block' end where id=res_id;
   end if;
   insert into external_calendar_events(channel_connection_id,external_uid,reservation_id,event_type,check_in,check_out,event_hash)
   values(cid,ev->>'uid',res_id,case when ev->>'cancelled'='true' then 'cancelled' else 'block' end,(ev->>'start')::date,(ev->>'end')::date,ev->>'hash')
   on conflict(channel_connection_id,external_uid) do update set reservation_id=excluded.reservation_id,event_type=excluded.event_type,
     check_in=excluded.check_in,check_out=excluded.check_out,event_hash=excluded.event_hash,last_seen_at=now();
 end loop;
 update reservations set status='cancelled' where id in(select reservation_id from external_calendar_events x where x.channel_connection_id=cid and x.event_type<>'removed' and not exists(select 1 from jsonb_array_elements(events) e where e->>'uid'=x.external_uid));
 get diagnostics d=row_count;
 update external_calendar_events x set event_type='removed' where channel_connection_id=cid and not exists(select 1 from jsonb_array_elements(events) e where e->>'uid'=x.external_uid);
 select count(*) into conflicts from inventory_conflicts i where i.unit_id=c.unit_id;
 update sync_runs set status='success',completed_at=now(),imported_count=n,updated_count=u,removed_count=d,conflict_count=conflicts where id=rid;
 update channel_connections set sync_status='success',last_synced_at=now(),last_error=null,lease_token=null,lease_until=null where id=cid;
end $$;

create function public.rotate_feed(uid uuid, hash text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not exists(select 1 from units where id=uid and owns_property(property_id)) then raise exception 'Unit not found'; end if;
 if hash is null then delete from unit_feed_tokens where unit_id=uid;
 elsif hash ~ '^[a-f0-9]{64}$' then insert into unit_feed_tokens(unit_id,token_hash) values(uid,hash) on conflict(unit_id) do update set token_hash=excluded.token_hash,created_at=now();
 else raise exception 'Invalid feed token hash'; end if;
end $$;
revoke execute on function public.begin_sync(uuid),public.finish_sync(uuid,uuid,uuid,jsonb,boolean),public.rotate_feed(uuid,text),public.owns_property(uuid) from public,anon;
grant execute on function public.begin_sync(uuid),public.finish_sync(uuid,uuid,uuid,jsonb,boolean),public.rotate_feed(uuid,text),public.owns_property(uuid) to authenticated;
