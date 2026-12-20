-- SafarBook owner controls. Apply once AFTER 004. Core app_schema_version() stays 4
-- so existing V4 clients can still sync. This add-on has its own capability check.
begin;
do $$ begin
 if public.app_schema_version() <> 4 then raise exception 'Install 004 first'; end if;
end $$;
alter table public.bookings add column if not exists archived_at timestamptz;
-- Expenses previously checked their parent only by a SELECT. Prevent new orphans
-- even if an expense and a deletion arrive concurrently. Do not rewrite old rows.
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.expenses'::regclass and conname='expense_trip_v5') then
  alter table public.expenses add constraint expense_trip_v5 foreign key (booking_id,owner_id)
  references public.bookings(id,owner_id) on delete no action not valid;
 end if;
end $$;

create table if not exists public.owner_reviews_v5 (
 owner_id uuid not null references auth.users(id) on delete cascade,
 booking_id uuid not null, session_key text not null, token uuid not null default gen_random_uuid(),
 revision text not null, reason text not null, expires_at timestamptz not null,
 primary key(owner_id,booking_id)
);
create table if not exists public.removed_trips_v5 (
 owner_id uuid not null references auth.users(id) on delete cascade,
 booking_id uuid not null, submission_key text, reference text not null,
 reason text not null, removed_at timestamptz not null default now(),
 primary key(owner_id,booking_id)
);
alter table public.owner_reviews_v5 enable row level security;
alter table public.removed_trips_v5 enable row level security;
revoke all on public.owner_reviews_v5,public.removed_trips_v5 from public,anon,authenticated;
-- The only app deletion path is the verified RPC. Leave protect_sales_v4 intact.
revoke delete on public.bookings from public,anon,authenticated;
create or replace function public.prevent_replay_v5() returns trigger language plpgsql
 security definer set search_path=pg_catalog,public as $$
begin
 if exists(select 1 from public.removed_trips_v5 r where r.owner_id=new.owner_id
    and (r.booking_id=new.id or (new.submission_key is not null and r.submission_key=new.submission_key))) then
  raise exception 'Backup or offline request contains a permanently deleted booking. Import stopped.';
 end if;
 return new;
end $$;
revoke execute on function public.prevent_replay_v5() from public,anon,authenticated;
drop trigger if exists prevent_replay_v5 on public.bookings;
create trigger prevent_replay_v5 before insert on public.bookings for each row execute function public.prevent_replay_v5();

-- Cancelled invoices can still have issuance evidence. Guard direct bill
-- deletion as well as deletion through a booking.
create or replace function public.protect_invoice_v5() returns trigger language plpgsql
 security definer set search_path=pg_catalog,public as $$
begin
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
revoke execute on function public.protect_invoice_v5() from public,anon,authenticated;
drop trigger if exists protect_invoice_v5 on public.bills;
create trigger protect_invoice_v5 before delete on public.bills for each row execute function public.protect_invoice_v5();

create or replace function public.booking_controls_v5(
 p_booking uuid, p_action text default 'preview', p_revision text default null,
 p_reason text default null, p_token uuid default null, p_reference text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare
 u uuid:=auth.uid(); b public.bookings%rowtype; claims jsonb:=auth.jwt();
 sess text:=nullif(claims->>'session_id',''); fresh boolean;
 revision text; ref text; issue text; payload jsonb; ticket uuid; reason text;
begin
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
 then issue:='issued';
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
revoke execute on function public.booking_controls_v5(uuid,text,text,text,uuid,text) from public,anon;
grant execute on function public.booking_controls_v5(uuid,text,text,text,uuid,text) to authenticated;
notify pgrst, 'reload schema';
commit;
