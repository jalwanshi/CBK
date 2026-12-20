-- Optional add-on after 005. No changes to business tables or core version.
begin;
do $$ begin
 if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='bookings' and column_name='archived_at') then raise exception 'Install 005_owner_controls first'; end if;
end $$;
create table if not exists public.push_devices (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 endpoint text unique not null check(length(endpoint) between 20 and 1800),
 keys jsonb not null, lang text not null, minutes integer[] not null,
 test_key uuid default gen_random_uuid(), last_ok timestamptz, touched timestamptz default now()
);
create table if not exists public.push_receipts (
 device uuid references public.push_devices(id) on delete cascade,
 event text, until_at timestamptz not null, primary key(device,event)
);
alter table public.push_devices enable row level security;
alter table public.push_receipts enable row level security;
revoke all on public.push_devices,public.push_receipts from public,anon,authenticated;
grant select,update,delete on public.push_devices to service_role;
grant select,delete on public.push_receipts to service_role;

create or replace function public.device_push(p_action text,p_sub jsonb,p_minutes integer[],p_lang text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); e text:=p_sub->>'endpoint'; d public.push_devices%rowtype;
begin
 if u is null then raise exception 'Sign in first';end if;
 if p_action='remove' then
  delete from public.push_devices where endpoint=e and owner_id=u;
  return '{"enabled":false}';
 elsif p_action in ('enable','sync','test') then
  if e !~ '^https://[^/]+/' or coalesce(p_sub#>>'{keys,p256dh}','') !~ '^[A-Za-z0-9_-]{87}$'
   or coalesce(p_sub#>>'{keys,auth}','') !~ '^[A-Za-z0-9_-]{22}$'
   or not (p_minutes <@ array[720,360,180,60,15]) or cardinality(p_minutes)>5
   or p_lang not in ('hi','en','hinglish') then raise exception 'Invalid subscription';end if;
  if p_action='enable' then
   perform pg_advisory_xact_lock(hashtext(u::text));
   if (select count(*) from public.push_devices where owner_id=u)>=10 and not exists(select from public.push_devices where owner_id=u and endpoint=e) then raise exception 'Device limit';end if;
   insert into public.push_devices(owner_id,endpoint,keys,minutes,lang) values(u,e,p_sub->'keys',p_minutes,p_lang)
   on conflict(endpoint) do nothing;
  end if;
  update public.push_devices set minutes=p_minutes,lang=p_lang,touched=now(),
   test_key=case when p_action='test' then gen_random_uuid() else test_key end
   where owner_id=u and endpoint=e and keys=p_sub->'keys' returning * into d;
  if not found and p_action<>'sync' then raise exception 'Re-register device';end if;
 elsif p_action='status' then
  select * into d from public.push_devices where owner_id=u and endpoint=e;
 else raise exception 'Unknown action';end if;
 return jsonb_build_object('enabled',d.id is not null,'pending',d.test_key is not null,'ok',d.last_ok);
end $$;
revoke all on function public.device_push(text,jsonb,integer[],text) from public,anon;
grant execute on function public.device_push(text,jsonb,integer[],text) to authenticated;

create or replace function public.claim_push(p_device uuid,p_event text,p_seconds integer)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 insert into public.push_receipts values(p_device,p_event,now()+make_interval(secs=>p_seconds))
 on conflict(device,event) do update set until_at=excluded.until_at where push_receipts.until_at<=now();
 return found;
end $$;
revoke all on function public.claim_push(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.claim_push(uuid,text,integer) to service_role;
notify pgrst,'reload schema';
commit;
