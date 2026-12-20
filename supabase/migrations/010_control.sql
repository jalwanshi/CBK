-- Run once after 009. Requires the verified Google owner to have signed in.
begin;
do $$ begin
 if to_regclass('sb51.config') is not null then raise exception '010 already installed';end if;
 if to_regprocedure('public.owner_cleanup_v8(text,uuid,uuid,text,boolean)') is null or to_regprocedure('public.read_receipt_v9(uuid)') is null then raise exception 'Run 008 and 009 first'; end if;
end $$;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema sb51;
revoke all on schema sb51 from public, anon, authenticated;
create table sb51.config(singleton boolean primary key default true check(singleton), admin_id uuid not null,maintenance boolean default false,registration text default 'Manual',banner text default '',disabled text[] not null default '{}',minimum int default 0);
insert into sb51.config(admin_id) values ((select u.id from auth.users u where lower(u.email)='ankitnishad703@gmail.com' and u.email_confirmed_at is not null and exists(select from auth.identities i where i.user_id=u.id and i.provider='google' and lower(i.identity_data->>'email')=lower(u.email) and i.identity_data->>'email_verified'='true')));
create table sb51.members(uid uuid primary key references auth.users on delete cascade, state text not null default 'new', deadline timestamptz, note text default '',kind text,proof text,disabled text[] not null default '{}',cutoff timestamptz,last_seen timestamptz,version text, pin text,attempts int default 0,blocked_until timestamptz, trip_tx bigint,finishing uuid,vehicle_limit int default 0,booking_limit int default 0,pin_session text, verified_at timestamptz,code uuid default gen_random_uuid());
do $$ begin if (select count(*) from sb51.config)<>1 then raise exception 'Admin Google identity missing';end if;end $$;
insert into sb51.members(uid,state,deadline) select id,case when id=admin_id then 'approved' else 'grace' end,now()+interval '7 days' from auth.users cross join sb51.config;
create table sb51.feed(id uuid primary key default gen_random_uuid(),who uuid references auth.users on delete cascade,kind text,body text,reply text,at timestamptz default now());
create index on sb51.feed(who,at desc);
create index on sb51.feed(at desc);
create function sb51.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from sb51.config c join auth.users u on u.id=c.admin_id where u.id=auth.uid() and lower(u.email)='ankitnishad703@gmail.com' and u.email_confirmed_at is not null and exists(select from auth.identities i where i.user_id=u.id and i.provider='google' and lower(i.identity_data->>'email')=lower(u.email) and i.identity_data->>'email_verified'='true'))
$$;
create function sb51.signed() returns timestamptz language sql stable set search_path='' as $$
 select to_timestamp(max((a->>'timestamp')::double precision)) from jsonb_array_elements(auth.jwt()->'amr') a where a->>'method'='oauth'
$$;
create function sb51.mode() returns text language sql stable security definer set search_path='' as $$
 select coalesce((select case
 when m.cutoff is not null and coalesce(sb51.signed(),'-infinity')<=m.cutoff then 'logout'
 when c.maintenance and not sb51.is_admin() then 'maintenance'
 when m.state in ('blocked','suspended') then m.state
 when m.state in ('grace','pending','correction') and m.deadline is not null then case when m.deadline>now() then 'grace' else 'readonly' end
 else m.state end from sb51.members m cross join sb51.config c where m.uid=auth.uid()),'new')
$$;
create function sb51.allowed(feature text) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select not (feature=any(c.disabled||m.disabled)) from sb51.members m cross join sb51.config c where m.uid=auth.uid()),false)
$$;
create function public.business_read_v51() returns boolean language sql stable security definer set search_path='' as $$ select sb51.mode() in ('approved','grace','readonly') $$;
grant execute on function public.business_read_v51() to authenticated;
create function sb51.check_write() returns trigger language plpgsql security definer set search_path='' as $$
declare s text; feature text; u uuid:=auth.uid(); r jsonb:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
 if u is not null then
 s:=sb51.mode();
 if s='readonly' and tg_table_name='bookings' and tg_op='UPDATE' and to_jsonb(old)->>'status'='ongoing' and r->>'status'='completed' then
  update sb51.members set trip_tx=txid_current(),finishing=(r->>'id')::uuid where uid=u;
 elsif s not in ('approved','grace') and not (s='readonly' and tg_table_name in ('booking_vehicles','payments','bills','bookings') and tg_op<>'DELETE' and exists(select from sb51.members where uid=u and trip_tx=txid_current() and finishing=coalesce(r->>'booking_id',r->>'id')::uuid)) then raise exception 'Account access restricted';end if;
 if tg_op='INSERT' and tg_table_name in ('bookings','vehicles') then
  perform 1 from sb51.members where uid=u for update;
  if tg_table_name='bookings' and exists(select from sb51.members where uid=u and booking_limit>0 and booking_limit<=(select count(*) from public.bookings where owner_id=u)) then raise exception 'Booking limit reached';end if;
  if tg_table_name='vehicles' and exists(select from sb51.members where uid=u and vehicle_limit>0 and vehicle_limit<=(select count(*) from public.vehicles where owner_id=u)) then raise exception 'Vehicle limit reached';end if;
 end if;
 if (r->>'owner_id')::uuid is distinct from u then raise exception 'Owner mismatch';end if;
 if not exists(select from public.reset_control_v8 where owner_id=u and executing=txid_current()) then
 feature:=case when tg_table_name='bookings' then case tg_op when 'INSERT' then 'new_booking' when 'DELETE' then 'delete' else 'edit_booking' end else tg_table_name end;
 if not sb51.allowed(feature) then raise exception 'Restricted: %',feature;end if;
 if tg_table_name='bookings' and tg_op='DELETE' and to_jsonb(old)->>'status'='completed' then raise exception 'Use verified cleanup'; end if;
 end if;
 end if;
 if tg_op='DELETE' then return old;else return new;end if;
end $$;
do $$ declare n text; begin
foreach n in array array['vehicles','customers','routes','bookings','booking_vehicles','payments','expenses','bills','invoice_adjustments','trip_requests','audit_logs','receipt_sequences','bill_sequences'] loop
 execute format('create policy access_51 on public.%I as restrictive for all to authenticated using ((select public.business_read_v51())) with check ((select public.business_read_v51()))',n);
 if n in ('vehicles','customers','routes','bookings','booking_vehicles','payments','expenses','bills','invoice_adjustments') then
 execute format('create trigger access_51 before insert or update or delete on public.%I for each row execute function sb51.check_write()',n);
 end if;
end loop;end $$;
create function public.profile_access_v51() returns boolean language sql stable security definer set search_path='' as $$select sb51.mode() not in ('logout','suspended','blocked','maintenance')$$;
create policy profile_51 on public.profiles as restrictive to authenticated using ((select public.profile_access_v51())) with check ((select public.profile_access_v51()));
create policy media_51 on storage.objects as restrictive to authenticated using(bucket_id<>'media' or (select public.profile_access_v51())) with check(bucket_id<>'media' or (select public.profile_access_v51()));
-- Private evidence. Only the applicant can write. Only the applicant and pinned reviewer read.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('proof51','proof51',false,3145728,array['image/jpeg','image/png','image/webp']);
create function public.is_admin_v51() returns boolean language sql stable security definer set search_path='' as $$select sb51.is_admin()$$;
create function public.proof_path_v51() returns text language sql stable security definer set search_path='' as $$select uid::text||'/'||code::text from sb51.members where uid=auth.uid() and state in ('new','grace','correction') and public.profile_access_v51()$$;
create policy proof_add51 on storage.objects for insert to authenticated with check(bucket_id='proof51' and name=public.proof_path_v51());
create policy proof_read51 on storage.objects for select to authenticated using(bucket_id='proof51' and (public.is_admin_v51() or split_part(name,'/',1)=auth.uid()::text));
create policy proof_remove51 on storage.objects for delete to authenticated using(bucket_id='proof51' and (public.is_admin_v51() or name=public.proof_path_v51()));

create function public.portal_v51(op text default 'me',args jsonb default '{}') returns jsonb language plpgsql security definer set search_path=pg_catalog,extensions as $$
declare u uuid:=auth.uid(); m sb51.members; c sb51.config; a boolean:=sb51.is_admin(); sid text:=auth.jwt()->>'session_id'; s text; target uuid:=(args->>'id')::uuid; v text:=coalesce(trim(args->>'value'),''); reason text:=left(coalesce(args->>'reason',''),240); flags text[]; res jsonb;
begin
 if u is null or nullif(sid,'') is null or op is null or length(args::text)>3000 then raise exception 'Login required';end if;
 select * into strict c from sb51.config;
 insert into sb51.members(uid,state) values(u,case c.registration when 'Automatic' then 'approved' when 'Closed' then 'closed' else 'new' end) on conflict do nothing;
 select * into strict m from sb51.members where uid=u for update;
 s:=sb51.mode();
 if s='logout' then return '{"state":"logout"}';end if;
 if op='me' then
 update sb51.members set last_seen=now(),version=left(args->>'version',20) where uid=u and (last_seen is null or last_seen<now()-interval '2 minutes');
 return jsonb_build_object('state',s,'admin',a,'original',m.state,'note',m.note,'deadline',m.deadline,'code',m.code,'pin',m.pin is not null,'disabled',m.disabled||c.disabled,'banner',c.banner,'minimum',c.minimum,'messages',coalesce((select jsonb_agg(x) from (select id,kind,body,reply,at from sb51.feed where (who=u or who is null) and kind in ('notice','support') order by at desc limit 15)x),'[]'));
 end if;
 if s in ('blocked','suspended','maintenance') then raise exception 'Unavailable';end if;
 if op in ('pin','change_pin') then
 if op='change_pin' and (coalesce(sb51.signed(),'-infinity')<now()-interval '5 minutes' or (m.pin is not null and sid=m.pin_session and coalesce(m.verified_at,'-infinity')<now()-interval '5 minutes')) then raise exception 'Sign in again with Google';end if;
 if op='change_pin' and v in ('0000','1111','2222','3333','4444','5555','6666','7777','8888','9999','1234','4321') then raise exception 'Choose another MPIN';end if;
 if op='change_pin' and v='' then update sb51.members set pin=null,attempts=0,blocked_until=null where uid=u;return 'true';end if;
 if v!~'^[0-9]{4}$' then raise exception 'Enter four digits';end if;
 if op='change_pin' then
 update sb51.members set pin=crypt(v,gen_salt('bf',10)),attempts=0,blocked_until=null,pin_session=sid,verified_at=now() where uid=u;
 return 'true';end if;
 if m.blocked_until>now() then return '{"locked":true}';end if;
 if m.pin is not null and crypt(v,m.pin)=m.pin then
 update sb51.members set attempts=0,verified_at=now(),pin_session=sid,blocked_until=null where uid=u; return 'true';end if;
 update sb51.members set attempts=(attempts+1)%5,blocked_until=case when attempts>=4 then now()+interval '15 minutes' end where uid=u;
 return jsonb_build_object('locked',m.attempts>=4);
 end if;
 if op='erase_proof' and a and target is not null then
 if exists(select from storage.objects o join sb51.members mm on o.name=mm.uid::text||'/'||mm.code::text where mm.uid=target and o.bucket_id='proof51') then raise exception 'Remove private file first';end if;
 update sb51.members set proof=null,code=gen_random_uuid() where uid=target and state in ('approved','rejected','correction');
 insert into sb51.feed(who,kind,body) values(target,'admin','Evidence cleared');
 return 'true';end if;
 if op='apply' then
 if m.state not in ('new','grace','correction') or c.registration='Closed' or length(v)<5 or length(v)>450 or not exists(select from public.profiles where id=u) then raise exception 'Check application details or contact support';end if;
 if not exists(select from storage.objects where bucket_id='proof51' and name=u::text||'/'||m.code::text) then raise exception 'Upload proof first';end if;
 update sb51.members set state='pending',kind=left(args->>'kind',45),proof=v,note='' where uid=u;
 insert into sb51.feed(who,kind,body) values(u,'application','Review requested');
 return 'true';
 end if;
 if op in ('support','error') then
 if length(v) not between 3 and 500 or (select count(*) from sb51.feed where who=u and kind=op and at>now()-interval '1 hour')>=8 then raise exception 'Check message or try later';end if;
 insert into sb51.feed(who,kind,body) values(u,op,v);return 'true';end if;
 if not a then raise exception 'Admin only';end if;
 if op='dashboard' then
 select jsonb_build_object('config',to_jsonb(c),'people',coalesce((select jsonb_agg(t order by t.created desc) from (
 select x.id,x.email,x.created_at created,x.last_sign_in_at login,p.phone,p.business_name business,p.full_name name,p.garage_location city,
 coalesce(y.state,'new') state,y.note,y.kind,y.proof,y.code,y.vehicle_limit,y.booking_limit,y.version,y.last_seen,y.disabled,y.deadline,
 (select count(*) from public.bookings b where b.owner_id=x.id) bookings,
 (select count(*) from public.vehicles b where b.owner_id=x.id) cars,
 (select count(*) from public.bills b where b.owner_id=x.id) invoices,
 (select count(*) from public.payments b where b.owner_id=x.id) payments,
 coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'seen',d.touched,'ok',d.last_ok,'lang',d.lang)) from public.push_devices d where d.owner_id=x.id),'[]') push,
 (select count(*) from public.push_devices b where b.owner_id=x.id) devices
 from auth.users x left join public.profiles p on p.id=x.id left join sb51.members y on y.uid=x.id)t),'[]'),
 'stats',(select jsonb_build_object('Bookings',count(*),'Running',count(*) filter(where status='ongoing'),'Completed',count(*) filter(where status='completed'),'Cancelled',count(*) filter(where status='cancelled'),'Today',count(*) filter(where (start_at at time zone 'Asia/Kolkata')::date=(now() at time zone 'Asia/Kolkata')::date),'Vehicles',(select count(*) from public.vehicles),'Invoices',(select count(*) from public.bills),'Devices',(select count(*) from public.push_devices)) from public.bookings),
 'resets',(select count(*) from public.reset_control_v8 where epoch is not null),
 'databaseBytes',pg_database_size(current_database()),'pendingReset',(select count(*) from public.reset_control_v8 ctl where ctl.target is null and ctl.prepared>now()-interval '3 minutes'),
 'lastPush',(select max(last_ok) from public.push_devices),
 'feed',coalesce((select jsonb_agg(x) from (select * from sb51.feed order by at desc limit 200)x),'[]'),
 'tickets',coalesce((select jsonb_agg(x) from (select * from sb51.feed where kind='support' and reply is null order by at limit 200)x),'[]')) into res;return res;
 end if;
 if op='notice' then
 if length(v) not between 3 and 350 then raise exception 'Check message length';end if;
 insert into sb51.feed(who,kind,body) values(target,'notice',v);
 elsif op='reply' then
 if length(v) not between 1 and 500 then raise exception 'Check reply';end if;
 insert into sb51.feed(who,kind,body) select who,'notice','Support replied. Open your inbox.' from sb51.feed where id=target and kind='support';
 update sb51.feed set reply=v where id=target and kind='support';
 target:=null;
 elsif op='settings' then
 select array(select jsonb_array_elements_text(args->'disabled')) into flags;
 if v not in ('Manual','Automatic','Closed') then raise exception 'Invalid mode';end if;
 update sb51.config set maintenance=coalesce((args->>'maintenance')::boolean,false),registration=v,banner=left(args->>'banner',180),disabled=flags,minimum=greatest(0,least(99999,(args->>'minimum')::int));
 update sb51.members set state=case when v='Automatic' then 'approved' else 'new' end where state='closed' and v<>'Closed';
 else
 if target is null or target=c.admin_id then raise exception 'Protected account';end if;
 insert into sb51.members(uid) values(target) on conflict do nothing;
 if op='status' and v in ('approved','rejected','correction','readonly','suspended','blocked','grace') then
 if v not in ('approved','grace') and length(trim(reason))<3 then raise exception 'Give a reason';end if;
 update sb51.members set state=v,note=reason,deadline=case when v='grace' then now()+interval '7 days' end where uid=target;
 if v in ('suspended','blocked') then delete from public.push_devices where owner_id=target;end if;
 elsif op='limits' then
 if (args->>'cars')::int not between 0 and 1000000 or (args->>'trips')::int not between 0 and 1000000 then raise exception 'Invalid limits';end if;
 update sb51.members set vehicle_limit=(args->>'cars')::int,booking_limit=(args->>'trips')::int where uid=target;
 elsif op='features' then
 update sb51.members set disabled=array(select jsonb_array_elements_text(args->'disabled')) where uid=target;
 elsif op='logout' then
 update sb51.members set cutoff=now() where uid=target;
 delete from public.push_devices where owner_id=target;
 elsif op='remove_device' then delete from public.push_devices where owner_id=target and id=v::uuid;
 elsif op='devices' then delete from public.push_devices where owner_id=target;
 else raise exception 'Unknown action'; end if;
 end if;
 if op='status' then insert into sb51.feed(who,kind,body) values(target,'notice','Account update · '||v||'. '||reason); end if;
 insert into sb51.feed(who,kind,body) values(target,'admin',op||' '||case when op='notice' then 'sent' else left(v,35) end||' '||reason);
 return 'true';
end $$;
revoke all on function public.portal_v51(text,jsonb) from public,anon;
grant execute on function public.portal_v51(text,jsonb) to authenticated;
create function sb51.activity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and not exists(select from public.reset_control_v8 where owner_id=auth.uid() and executing=txid_current()) then
 insert into sb51.feed(who,kind,body) values(auth.uid(),'activity',lower(tg_op)||' · '||tg_table_name);
 end if;
 return null;
end $$;
do $$ declare n text;begin
foreach n in array array['bookings','vehicles','payments','bills','expenses'] loop
execute format('create trigger activity_51 after insert or update or delete on public.%I for each row execute function sb51.activity()',n);end loop;
end $$;
create or replace function public.owner_cleanup_v8(p_action text, p_booking uuid default null,
 p_ticket uuid default null,p_phrase text default null,p_ack boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare
 u uuid:=auth.uid(); session_id text:=nullif(auth.jwt()->>'session_id','');
 r public.reset_control_v8; b public.bookings; i public.bills;
 snap jsonb; counts jsonb; fingerprint text; phrase text; paths jsonb:='[]'; k text; t uuid; wait_s int;
begin
 if sb51.mode() not in ('approved','grace') or not sb51.allowed(case when p_booking is null then 'reset' else 'delete' end) then raise exception 'Restricted'; end if;
 if u is null or session_id is null or not exists(
   select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]')) a
   where a->>'method' in ('oauth','password','otp','totp','webauthn','sso/saml')
   and (a->>'timestamp')::numeric between extract(epoch from now())-300 and extract(epoch from now())+5
 ) then raise exception 'RELOGIN';end if;
 if p_action is null or p_action not in ('prepare_reset','prepare_trip','reset','trip')
    or (p_action in ('reset','prepare_reset'))<>(p_booking is null) then raise exception 'Invalid scope';end if;
 insert into public.reset_control_v8(owner_id) values(u) on conflict do nothing;
 select * into strict r from public.reset_control_v8 where owner_id=u for update;
 wait_s:=case when p_booking is null or r.challenge like 'ERASE %' then 20 else 8 end;
 if p_action in ('reset','trip') then
   if p_ack is not true or r.ticket is null or r.ticket is distinct from p_ticket or r.target is distinct from p_booking
    or session_id is distinct from r.sid or r.challenge is distinct from p_phrase
    or now()<r.prepared+make_interval(secs=>wait_s) or now()>r.prepared+interval '3 minutes'
    then raise exception 'INVALID_CONFIRMATION';end if;
 end if;
 if p_booking is not null then
  select * into strict b from public.bookings where owner_id=u and id=p_booking for update;
  if b.status='completed' and b.journey_status='completed' then
  snap:=public.booking_controls_v5(b.id,'preview');
  if b.refund_status in ('due','partial') or exists(select from public.payments where booking_id=b.id and transaction_status='pending_sync')
   or exists(select from public.payments x join public.payments y on y.id=x.original_transaction_id where (x.booking_id=b.id) is distinct from (y.booking_id=b.id))
   or exists(select from public.payments x join public.bills y on y.id=x.invoice_id where (x.booking_id=b.id) is distinct from (y.booking_id=b.id))
   or exists(select from public.bills x join public.bills y on y.id in(x.replaces_bill_id,x.replaced_by_bill_id) where (x.booking_id=b.id) is distinct from (y.booking_id=b.id))
   or exists(select from public.invoice_adjustments x join public.bills y on y.id=x.invoice_id where (x.booking_id=b.id) is distinct from (y.booking_id=b.id))
   then raise exception 'Resolve refunds, sync or linked records first';end if;
  fingerprint:=snap->>'revision';
  counts:=jsonb_build_object('bookings',1,'bills',jsonb_array_length(snap->'bills'),'payments',jsonb_array_length(snap->'payments'),'expenses',jsonb_array_length(snap->'expenses'),'corrections',jsonb_array_length(snap->'adjustments'));
  phrase:='ERASE '||(snap->>'reference')||' '||upper(left(gen_random_uuid()::text,4));
  wait_s:=20;
  else
  if b.status not in ('confirmed','cancelled') or b.actual_start_at is not null or b.started_at is not null
    or b.actual_return_at is not null or b.completed_at is not null or b.booking_number is null then raise exception 'NOT_ELIGIBLE';end if;
  select * into strict i from public.bills where booking_id=b.id and owner_id=u for update;
  if i.status<>'cancelled' or i.invoice_kind<>'final' or i.link_revoked is not true or i.finalized_at is null
   or not coalesce(i.audit_log @> '[{"action":"void_early_invoice"}]'::jsonb,false)
   or i.replaces_bill_id is not null or i.replaced_by_bill_id is not null or i.revision_reason is not null
   or exists(select from public.bills where i.id in (replaces_bill_id,replaced_by_bill_id))
   or exists(select from public.payments where booking_id=b.id or invoice_id=i.id)
   or exists(select from public.expenses where booking_id=b.id)
   or exists(select from public.invoice_adjustments where booking_id=b.id or invoice_id=i.id)
   then raise exception 'NOT_ELIGIBLE';end if;
  snap:=public.booking_controls_v5(b.id,'preview');
  fingerprint:=snap->>'revision';
  counts:=jsonb_build_object('bookings',1,'bills',1,'payments',0,'expenses',0);
  phrase:='DELETE '||b.booking_number; end if;
 else
  -- Lock this owner's parent and children for final comparison, never other owners.
  if p_action='reset' then
    perform 1 from auth.users where id=u for update;
    perform 1 from public.profiles where id=u for update;
    foreach k in array array['vehicles','customers','routes','bookings','booking_vehicles','bills','payments','expenses','invoice_adjustments','audit_logs','bill_sequences','receipt_sequences'] loop
     execute format('select 1 from public.%I where owner_id=$1 for update',k) using u;
    end loop;
  end if;
  if exists(select from public.bookings where owner_id=u and status='ongoing') then raise exception 'ACTIVE_TRIP'; end if;
  if exists(select from public.bills x join public.bills y on y.id in (x.replaces_bill_id,x.replaced_by_bill_id) where y.owner_id=u and x.owner_id<>u)
  or exists(select from public.payments x join public.payments y on y.id=x.original_transaction_id where y.owner_id=u and x.owner_id<>u)
  or exists(select from public.invoice_adjustments a join public.bills y on a.invoice_id=y.id where y.owner_id=u and a.owner_id<>u)
  then raise exception 'Linked records need review';end if;
  snap:=public.export_owner_v4();
  select jsonb_object_agg(key,jsonb_array_length(value)),
    md5(string_agg(key||coalesce((select string_agg(md5(v::text),'' order by v::text) from jsonb_array_elements(value) v),''),',' order by key))
   into counts,fingerprint from jsonb_each(snap);
  select coalesce(jsonb_agg(name order by name),'[]'::jsonb) into paths from storage.objects
   where bucket_id='media' and split_part(name,'/',1)=u::text;
  counts:=counts||jsonb_build_object('media',jsonb_array_length(paths));
  fingerprint:=md5(fingerprint||paths::text);
  phrase:='RESET '||upper(left(gen_random_uuid()::text,8));
 end if;
 if p_action in ('prepare_reset','prepare_trip') then
   t:=gen_random_uuid();
   update public.reset_control_v8 set ticket=t,prepared=clock_timestamp(),sid=session_id,target=p_booking,
    stamp=fingerprint,challenge=phrase where owner_id=u;
   return jsonb_build_object('ticket',t,'counts',counts,'phrase',phrase,'wait',wait_s,'owner',u,'bill',i.bill_number);
 end if;
 if fingerprint is null or fingerprint is distinct from r.stamp then raise exception 'REVIEW_CHANGED'; end if;
 update public.reset_control_v8 set executing=txid_current(),ticket=null where owner_id=u;
 if p_booking is null then
   delete from public.push_devices where owner_id=u;
   delete from public.invoice_adjustments where owner_id=u;
   delete from public.payments where owner_id=u;
   delete from public.expenses where owner_id=u;
   delete from public.removed_trips_v5 where owner_id=u;
   delete from public.audit_logs where owner_id=u;
 else
   insert into public.removed_trips_v5(owner_id,booking_id,submission_key,reference,reason) values(u,b.id,b.submission_key,'removed','owner');
   delete from public.audit_logs where owner_id=u and entity_id in
   (select id from public.payments where booking_id=b.id union select id from public.expenses where booking_id=b.id union select id from public.bills where booking_id=b.id union select id from public.invoice_adjustments where booking_id=b.id);
   delete from public.invoice_adjustments where booking_id=b.id and owner_id=u;
   delete from public.payments where booking_id=b.id and owner_id=u;
   delete from public.expenses where booking_id=b.id and owner_id=u;
   delete from public.push_receipts pr using public.push_devices d where d.id=pr.device and d.owner_id=u and pr.event like 'trip/'||b.id::text||'/%';
   delete from public.audit_logs where owner_id=u and (entity_id in (b.id,i.id) or entity_id in (select id from public.booking_vehicles where booking_id=b.id));
 end if;
 delete from public.trip_requests where owner_id=u and (p_booking is null or booking_id=p_booking);
 delete from public.owner_reviews_v5 where owner_id=u and (p_booking is null or booking_id=p_booking);
 delete from public.bills where owner_id=u and (p_booking is null or booking_id=p_booking);
 delete from public.bookings where owner_id=u and (p_booking is null or id=p_booking);
 if p_booking is not null and not found then raise exception 'Booking unavailable';end if;
 if exists(select from public.bookings where owner_id=u and (p_booking is null or id=p_booking)) or exists(select from public.payments where owner_id=u and (p_booking is null or booking_id=p_booking)) or exists(select from public.bills where owner_id=u and (p_booking is null or booking_id=p_booking)) or exists(select from public.expenses where owner_id=u and (p_booking is null or booking_id=p_booking)) then raise exception 'Cleanup incomplete';end if;
 if p_booking is null then
  delete from public.customers where owner_id=u;
  delete from public.routes where owner_id=u;
  delete from public.vehicles where owner_id=u;
  delete from public.bill_sequences where owner_id=u;
  delete from public.receipt_sequences where owner_id=u;
  delete from public.profiles where id=u;
  if exists(select from public.profiles where id=u) or exists(select from public.vehicles where owner_id=u) or exists(select from public.customers where owner_id=u) then raise exception 'Reset incomplete';end if;
 end if;
 update public.reset_control_v8 set executing=null,prepared=null,stamp=null,sid=null,target=null,challenge=null,
  epoch=case when p_booking is null then gen_random_uuid() else epoch end where owner_id=u returning * into r;
 insert into sb51.feed(who,kind,body) values(u,'security',case when p_booking is null then 'Account reset completed' else 'Trip erased' end);
 return jsonb_build_object('done',true,'owner',u,'media',paths,'epoch',r.epoch);
end $$;
create or replace function public.booking_controls_v5(
 p_booking uuid, p_action text default 'preview', p_revision text default null,
 p_reason text default null, p_token uuid default null, p_reference text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare
 u uuid:=auth.uid(); b public.bookings%rowtype; claims jsonb:=auth.jwt();
 sess text:=nullif(claims->>'session_id',''); fresh boolean;
 revision text; ref text; issue text; payload jsonb; ticket uuid; reason text;
begin
 if not public.business_read_v51() or (p_action<>'preview' and sb51.mode()='readonly') or (p_action in ('prepare','delete') and not sb51.allowed('delete')) then raise exception 'Restricted';end if;
 if u is null then raise exception 'Not authenticated'; end if;
 select * into b from public.bookings where owner_id=u and id=p_booking for update;
 if not found then raise exception 'Booking unavailable'; end if;
 if p_action in ('archive','restore') then
  if (p_action='archive') <> (b.archived_at is not null) then
   update public.bookings set archived_at=case when p_action='archive' then now() else null end
     where id=b.id and owner_id=u;
   insert into public.audit_logs(owner_id,entity_type,entity_id,action,performed_by)
    values(u,'booking',b.id,p_action,u::text);
  end if;
  return jsonb_build_object('result',p_action,'id',b.id);
 end if;
 if p_action is null or p_action not in ('preview','prepare','delete') then raise exception 'Unknown action'; end if;
 -- A refreshed token alone must never count as a new sign-in.
 fresh:=sess is not null and exists(
  select 1 from jsonb_array_elements(coalesce(claims->'amr','[]'::jsonb)) a
   where a->>'method' in ('oauth','password','otp','totp','webauthn','sso/saml')
     and (a->>'timestamp')::numeric between extract(epoch from now())-600 and extract(epoch from now())+5);
 ref:=coalesce(nullif(btrim(b.booking_number),''),b.id::text);
 -- Block concurrent edits to every child that could change the owner's decision.
 perform 1 from public.payments where booking_id=b.id order by id for update;
 perform 1 from public.expenses where booking_id=b.id order by id for update;
 perform 1 from public.bills where booking_id=b.id order by id for update;
 perform 1 from public.booking_vehicles where booking_id=b.id order by id for update;
 perform 1 from public.invoice_adjustments where booking_id=b.id order by id for update;
 if b.bill_no is not null or exists(select 1 from public.bills x where x.booking_id=b.id and (
  x.status not in ('draft','cancelled') or x.finalized_at is not null or x.first_printed_at is not null
  or x.last_printed_at is not null or x.print_count>0 or x.replaces_bill_id is not null
  or x.replaced_by_bill_id is not null or x.revision_reason is not null or
  x.audit_log::text ~* '(finaliz|issued|replaced|adjusted|credit_note|revision)'))
  or exists(select 1 from public.invoice_adjustments a where a.booking_id=b.id or
      a.invoice_id in (select id from public.bills where booking_id=b.id))
  or exists(select 1 from public.bills x join public.bills y on y.id in (x.replaces_bill_id,x.replaced_by_bill_id) where y.booking_id=b.id)
 or b.status='completed' then issue:='issued';
 elsif b.status='ongoing' then issue:='ongoing';
 elsif b.refund_status in ('due','partial') or exists(select 1 from public.payments where booking_id=b.id and transaction_status='pending_sync')
  then issue:='pending';
 elsif exists(select 1 from public.payments x join public.payments y on y.id=x.original_transaction_id
    where (x.booking_id=b.id)<>(y.booking_id=b.id))
  or exists(select 1 from public.payments x join public.bills y on y.id=x.invoice_id
    where (x.booking_id=b.id)<>(y.booking_id=b.id)) then issue:='linked';
 end if;
 payload:=jsonb_build_object(
 'booking',to_jsonb(b),
 'payments',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.payments x where x.booking_id=b.id and x.owner_id=u),'[]'),
 'expenses',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.expenses x where x.booking_id=b.id and x.owner_id=u),'[]'),
 'bills',coalesce((select jsonb_agg(to_jsonb(x)-'public_token'-'snapshot' order by x.id) from public.bills x where x.booking_id=b.id and x.owner_id=u),'[]'),
 'adjustments',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.invoice_adjustments x where x.booking_id=b.id and x.owner_id=u),'[]'),
 'vehicles',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from public.booking_vehicles x where x.booking_id=b.id and x.owner_id=u),'[]'),
 'reference',ref,'blocked',issue);
 -- Equality stamp for stale previews. The random single-use ticket authorizes step two.
 revision:=md5(payload::text || coalesce((select string_agg(snapshot::text,',' order by id) from public.bills where booking_id=b.id),''));
 if p_action='preview' then return payload || jsonb_build_object('fresh',fresh,'revision',revision); end if;
 if not fresh then raise exception 'Reauthenticate'; end if;
 if issue is not null then raise exception 'Protected booking'; end if;
 if revision is distinct from p_revision then raise exception 'Review changed'; end if;
 if p_action='prepare' then
  if p_reason is null or p_reason not in ('test','mistake') then raise exception 'Select test or mistaken record'; end if;
  delete from public.owner_reviews_v5 where owner_id=u and (expires_at<=now() or booking_id=b.id);
  insert into public.owner_reviews_v5(owner_id,booking_id,session_key,revision,reason,expires_at)
    values(u,b.id,sess,revision,p_reason,now()+interval '3 minutes') returning token into ticket;
  return jsonb_build_object('token',ticket);
 end if;
 if p_reference is distinct from ref then raise exception 'Wrong booking number'; end if;
 delete from public.owner_reviews_v5 where owner_id=u and booking_id=b.id and token=p_token and
   session_key=sess and expires_at>now() and owner_reviews_v5.revision=p_revision returning owner_reviews_v5.reason into reason;
 if not found then raise exception 'Review expired'; end if;
 -- One transaction. Delete only explicitly reviewed rows. No customer, vehicle,
 -- number sequence or previously issued document is removed. Audit records survive.
 insert into public.removed_trips_v5(owner_id,booking_id,submission_key,reference,reason)
  values(u,b.id,b.submission_key,ref,reason);
 insert into public.audit_logs(owner_id,entity_type,entity_id,action,performed_by,reason,new_value)
 values(u,'booking',b.id,'permanent_delete',u::text,reason,jsonb_build_object('reference',ref,
  'payments',jsonb_array_length(payload->'payments'),'expenses',jsonb_array_length(payload->'expenses'),
  'unissued_bills',jsonb_array_length(payload->'bills')));
 delete from public.expenses where booking_id=b.id and owner_id=u;
 delete from public.payments where booking_id=b.id and owner_id=u;
 delete from public.bills where booking_id=b.id and owner_id=u and status in ('draft','cancelled');
 delete from public.bookings where id=b.id and owner_id=u;
 if not found then raise exception 'Booking unavailable'; end if;
 return jsonb_build_object('id',b.id,'result','delete');
end $$;
create or replace function public.receipt_link_v9(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare c uuid;t uuid;
begin
 if sb51.mode() not in ('approved','grace') or not sb51.allowed('receipts') then raise exception 'Restricted';end if;
 select customer_id into strict c from public.bookings where id=p_id and owner_id=auth.uid() and booking_status='confirmed' and archived_at is null for update;
 insert into public.receipt_links_v9 as a(booking_id,customer_id,expires) values(p_id,c,now()+interval '30 days')
 on conflict(booking_id) do update set customer_id=c,expires=excluded.expires,token=case when a.customer_id is distinct from c or a.expires<=now() then gen_random_uuid() else a.token end returning token into t;
 return t;
end $$;
create or replace function public.read_receipt_v9(p_token uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('brand',coalesce(nullif(p.business_name,''),p.full_name),'car',v.name,
'booking_number',to_jsonb(b)->'booking_number',
'start_at',to_jsonb(b)->'start_at',
'pickup',to_jsonb(b)->'pickup',
'drop_place',to_jsonb(b)->'drop_place',
'via_stops',to_jsonb(b)->'via_stops',
'status',to_jsonb(b)->'status',
'booking_status',to_jsonb(b)->'booking_status',
'journey_status',to_jsonb(b)->'journey_status',
'fare_type',to_jsonb(b)->'fare_type',
'rate',to_jsonb(b)->'rate',
'min_km',to_jsonb(b)->'min_km',
'base_price',to_jsonb(b)->'base_price',
'free_km',to_jsonb(b)->'free_km',
'fixed_price',to_jsonb(b)->'fixed_price',
'estimated_km',to_jsonb(b)->'estimated_km',
'start_odo',to_jsonb(b)->'start_odo',
'end_odo',to_jsonb(b)->'end_odo',
'chargeable_distance',to_jsonb(b)->'chargeable_distance',
'final_approved_fare',to_jsonb(b)->'final_approved_fare',
'driver_charge',to_jsonb(b)->'driver_charge',
'toll',to_jsonb(b)->'toll',
'parking',to_jsonb(b)->'parking',
'night_halt',to_jsonb(b)->'night_halt',
'waiting_charges',to_jsonb(b)->'waiting_charges',
'extra_km_charges',to_jsonb(b)->'extra_km_charges',
'other_charge',to_jsonb(b)->'other_charge',
'discount',to_jsonb(b)->'discount',
'discount_type',to_jsonb(b)->'discount_type',
'discount_value',to_jsonb(b)->'discount_value',
'booking_fee',to_jsonb(b)->'booking_fee',
'gst_enabled',to_jsonb(b)->'gst_enabled',
'gst_rate',to_jsonb(b)->'gst_rate',
'gst_type',to_jsonb(b)->'gst_type',
'payments',(select jsonb_agg(jsonb_build_object('amount',x.amount,'category',x.category,'allocation',x.allocation,'adjusts_bill',x.adjusts_bill,'is_advance',x.is_advance,'transaction_status',x.transaction_status)) from public.payments x where x.owner_id=b.owner_id and x.booking_id=b.id))
from public.receipt_links_v9 r join public.bookings b on b.id=r.booking_id join public.profiles p on p.id=b.owner_id left join public.vehicles v on v.id=b.vehicle_id and v.owner_id=b.owner_id
where exists(select from sb51.members m cross join sb51.config c where m.uid=b.owner_id and m.state not in ('suspended','blocked','rejected') and not ('receipts'=any(m.disabled||c.disabled))) and r.token=p_token and r.expires>now() and r.customer_id=b.customer_id and b.booking_status='confirmed' and b.archived_at is null
$$;
create or replace function public.device_push(p_action text,p_sub jsonb,p_minutes integer[],p_lang text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); e text:=p_sub->>'endpoint'; d public.push_devices%rowtype;
begin
 if p_action<>'remove' and not public.profile_access_v51() then raise exception 'Restricted';end if;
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
revoke all on all functions in schema sb51 from public,anon,authenticated;
revoke all on all tables in schema sb51 from public,anon,authenticated;
grant execute on function public.profile_access_v51(),public.is_admin_v51(),public.proof_path_v51() to authenticated;
-- Push dispatch sees public announcements and routing IDs only.
create function public.notice_jobs_v51() returns jsonb language sql security definer set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'owner',case when f.kind='application' then c.admin_id else f.who end,'message',case when f.kind='application' then 'New application awaiting review' else left(f.body,150) end,'review',f.kind='application')),'[]') from sb51.feed f cross join sb51.config c where f.kind in ('notice','application') and f.at>now()-interval '1 hour'
$$;
revoke all on function public.notice_jobs_v51() from public,anon,authenticated;
grant execute on function public.notice_jobs_v51() to service_role;
grant select on public.bookings,public.payments,public.vehicles to service_role;
commit;
