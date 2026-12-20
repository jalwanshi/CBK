-- SafarBook v0.5.0 add-on. Run after 005, 006 and 007. Installation deletes nothing.
begin;
do $$ begin
 if to_regprocedure('public.void_early_invoice_v7(uuid,uuid,text,text,text)') is null or to_regclass('public.push_devices') is null then
 raise exception 'Apply 005, 006 and 007 first'; end if;
end $$;
create table if not exists public.reset_control_v8(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 epoch uuid, sid text, target uuid, stamp text, challenge text, ticket uuid,
 prepared timestamptz, executing bigint
);
alter table public.reset_control_v8 enable row level security;
revoke all on public.reset_control_v8 from public,anon,authenticated;
create or replace function public.reset_epoch_v8() returns uuid language sql stable security definer set search_path=pg_catalog,public as $$
 select epoch from public.reset_control_v8 where owner_id=auth.uid()
$$;
-- The original triggers still protect every ordinary DELETE. Only the transaction
-- that consumed the owner ticket can delete the reviewed scope.
create or replace function public.protect_sales_v4() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if old.owner_id=auth.uid() and exists(select 1 from public.reset_control_v8 r
  where r.owner_id=old.owner_id and r.executing=txid_current() and (r.target is null or r.target=case when tg_table_name='bookings' then old.id else (to_jsonb(old)->>'booking_id')::uuid end)) then return old; end if;
 if auth.uid() is null then return old; end if;
 if tg_table_name='bookings' then
   if exists(select 1 from public.payments where booking_id=old.id)
    or exists(select 1 from public.bills where booking_id=old.id and status not in ('cancelled','draft'))
    or exists(select 1 from public.expenses where booking_id=old.id) then
      raise exception 'This booking has financial records. Cancel it to keep the ledger intact.';
   end if;
 elsif old.status not in ('draft','cancelled') then
   raise exception 'Issued invoices must be revised instead of deleted.';
 end if;
 return old;
end $$;
create or replace function public.protect_invoice_v5() returns trigger language plpgsql
 security definer set search_path=pg_catalog,public as $$
begin
 if old.owner_id=auth.uid() and exists(select 1 from public.reset_control_v8 r
  where r.owner_id=old.owner_id and r.executing=txid_current() and (r.target is null or r.target=old.booking_id)) then return old; end if;
 if auth.uid() is not null and (
  old.status not in ('draft','cancelled') or old.finalized_at is not null
  or old.first_printed_at is not null or old.last_printed_at is not null or old.print_count>0
  or old.replaces_bill_id is not null or old.replaced_by_bill_id is not null or old.revision_reason is not null
  or old.audit_log::text ~* '(finaliz|issued|replaced|adjusted|credit_note|revision)'
  or exists(select 1 from public.invoice_adjustments where invoice_id=old.id)
  or exists(select 1 from public.bills where old.id in (replaces_bill_id,replaced_by_bill_id))
 ) then raise exception 'Issued invoice history is protected'; end if;
 return old;
end $$;
create or replace function public.owner_cleanup_v8(p_action text, p_booking uuid default null,
 p_ticket uuid default null,p_phrase text default null,p_ack boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare
 u uuid:=auth.uid(); session_id text:=nullif(auth.jwt()->>'session_id','');
 r public.reset_control_v8; b public.bookings; i public.bills;
 snap jsonb; counts jsonb; fingerprint text; phrase text; paths jsonb:='[]'; k text; t uuid; wait_s int;
begin
 if u is null or session_id is null or not exists(
   select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]')) a
   where a->>'method' in ('oauth','password','otp','totp','webauthn','sso/saml')
   and (a->>'timestamp')::numeric between extract(epoch from now())-300 and extract(epoch from now())+5
 ) then raise exception 'RELOGIN';end if;
 if p_action is null or p_action not in ('prepare_reset','prepare_trip','reset','trip')
    or (p_action in ('reset','prepare_reset'))<>(p_booking is null) then raise exception 'Invalid scope';end if;
 insert into public.reset_control_v8(owner_id) values(u) on conflict do nothing;
 select * into strict r from public.reset_control_v8 where owner_id=u for update;
 wait_s:=case when p_booking is null then 20 else 8 end;
 if p_action in ('reset','trip') then
   if p_ack is not true or r.ticket is null or r.ticket is distinct from p_ticket or r.target is distinct from p_booking
    or session_id is distinct from r.sid or r.challenge is distinct from p_phrase
    or now()<r.prepared+make_interval(secs=>wait_s) or now()>r.prepared+interval '3 minutes'
    then raise exception 'INVALID_CONFIRMATION';end if;
 end if;
 if p_booking is not null then
  select * into strict b from public.bookings where owner_id=u and id=p_booking for update;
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
  phrase:='DELETE '||b.booking_number;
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
   delete from public.push_receipts pr using public.push_devices d where d.id=pr.device and d.owner_id=u and pr.event like 'trip/'||b.id::text||'/%';
   delete from public.audit_logs where owner_id=u and (entity_id in (b.id,i.id) or entity_id in (select id from public.booking_vehicles where booking_id=b.id));
 end if;
 delete from public.trip_requests where owner_id=u and (p_booking is null or booking_id=p_booking);
 delete from public.owner_reviews_v5 where owner_id=u and (p_booking is null or booking_id=p_booking);
 delete from public.bills where owner_id=u and (p_booking is null or booking_id=p_booking);
 delete from public.bookings where owner_id=u and (p_booking is null or id=p_booking);
 if p_booking is not null and not found then raise exception 'Booking unavailable';end if;
 if p_booking is null then
  delete from public.customers where owner_id=u;
  delete from public.routes where owner_id=u;
  delete from public.vehicles where owner_id=u;
  delete from public.bill_sequences where owner_id=u;
  delete from public.receipt_sequences where owner_id=u;
  delete from public.profiles where id=u;
 end if;
 update public.reset_control_v8 set executing=null,prepared=null,stamp=null,sid=null,target=null,challenge=null,
  epoch=case when p_booking is null then gen_random_uuid() else epoch end where owner_id=u returning * into r;
 return jsonb_build_object('done',true,'owner',u,'media',paths,'epoch',r.epoch);
end $$;
revoke all on function public.owner_cleanup_v8(text,uuid,uuid,text,boolean),public.reset_epoch_v8() from public,anon;
grant execute on function public.owner_cleanup_v8(text,uuid,uuid,text,boolean),public.reset_epoch_v8() to authenticated;
commit;
