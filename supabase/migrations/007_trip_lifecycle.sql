-- SafarBook 0.5.0. Apply after 005. Does not alter historical rows.
begin;
create or replace function public.trip_guard_v7() returns trigger
language plpgsql set search_path=pg_catalog,public as $$
begin
 if current_setting('safarbook.restore',true)='on' then return new; end if;
 if tg_op='UPDATE' then
  if old.status in ('completed','cancelled') and old.status<>new.status then
   raise exception 'Closed trip cannot change status'; end if;
  if new.archived_at is not null and old.archived_at is null and new.status not in ('completed','cancelled') then
   raise exception 'Cancel or finish before archiving'; end if;
  if new.status=old.status and new.journey_status=old.journey_status and
    new.actual_start_at is not distinct from old.actual_start_at and new.actual_return_at is not distinct from old.actual_return_at then return new; end if;
  if old.status='ongoing' and new.status not in ('ongoing','completed','cancelled') then raise exception 'Trip already started'; end if;
 end if;
 if new.status='completed' then
  if tg_op='INSERT' or old.status<>'ongoing' or old.journey_status<>'in_progress' or old.actual_start_at is null
    or new.actual_start_at is distinct from old.actual_start_at or new.journey_status<>'completed'
    or new.actual_return_at is null or new.actual_return_at<new.actual_start_at or new.actual_return_at>now()
    or new.completed_at is null or new.final_approved_fare is null or new.final_approved_fare<0 then
    raise exception 'Start the journey and approve the fare and return time before completion'; end if;
 elsif new.status='ongoing' then
  if tg_op='INSERT' or old.status<>'confirmed' or old.journey_status<>'not_started' or new.archived_at is not null
    or new.journey_status<>'in_progress' or new.actual_start_at is null or new.actual_start_at>now() then
   raise exception 'Check booking status, archive and actual start time'; end if;
 elsif new.status in ('confirmed','enquiry') and new.journey_status<>'not_started' then
  raise exception 'Invalid journey status';
 end if;
 if new.status in ('ongoing','completed') and exists(select 1 from public.bills where booking_id=new.id and invoice_kind='final' and status in ('finalized','adjusted')) then
  raise exception 'Review premature invoice in Manage booking first'; end if;
 return new;
end $$;
drop trigger if exists trip_guard_v7 on public.bookings;
create trigger trip_guard_v7 before insert or update on public.bookings for each row execute function public.trip_guard_v7();

create or replace function public.invoice_guard_v7() returns trigger
language plpgsql set search_path=pg_catalog,public as $$
declare b public.bookings;
begin
 if current_setting('safarbook.restore',true)='on' then return new; end if;
 if tg_op='UPDATE' then
  if new.booking_id<>old.booking_id or new.invoice_kind<>old.invoice_kind or new.owner_id<>old.owner_id then raise exception 'Invoice identity locked'; end if;
  if old.status='cancelled' and (new.status<>'cancelled' or not new.link_revoked) then raise exception 'Voided invoice is locked'; end if;
  if old.status='finalized' and new.status='cancelled' and current_setting('safarbook.void',true) is distinct from old.id::text then raise exception 'Use owner review'; end if;
  if old.status<>'draft' and new.status='draft' then raise exception 'Issued invoice is locked'; end if;
  if old.status='draft' and new.status in ('finalized','adjusted') and current_setting('safarbook.issue',true) is distinct from old.id::text then
   raise exception 'Use Issue invoice before printing'; end if;
 elsif new.status<>'draft' then raise exception 'Begin with a draft';
 end if;
 if new.status='cancelled' then new.link_revoked:=true; return new; end if;
 if tg_op='UPDATE' and new.print_count>old.print_count then
  new.first_printed_at:=coalesce(old.first_printed_at,now());
 end if;
 -- Allow a legacy draft's audit log and link revocation to accompany payments/edits.
 if new.invoice_kind='final' and (tg_op='INSERT' or (old.status='draft' and (new.status<>'draft' or old.snapshot is distinct from new.snapshot)) or new.print_count>old.print_count or new.public_token<>old.public_token or (old.status='finalized' and new.status in ('adjusted','replaced'))) then
  select * into b from public.bookings where id=new.booking_id and owner_id=new.owner_id for update;
  if not found or b.status<>'completed' or b.journey_status<>'completed' or b.actual_start_at is null
     or b.actual_return_at is null or b.actual_return_at<b.actual_start_at or b.final_approved_fare is null then
   raise exception 'Complete journey and approve fare first'; end if;
 end if;
 if new.status='draft' then new.link_revoked:=true; end if;
 return new;
end $$;
drop trigger if exists invoice_guard_v7 on public.bills;
create trigger invoice_guard_v7 before insert or update on public.bills for each row execute function public.invoice_guard_v7();

create or replace function public.issue_invoice_v7(p_bill uuid,p_stamp timestamptz,p_amount numeric,p_booking_stamp timestamptz)
returns public.bills language plpgsql security invoker set search_path=pg_catalog,public as $$
declare i public.bills; b public.bookings;
begin
 select * into b from public.bookings where owner_id=auth.uid() and id=(select booking_id from public.bills where id=p_bill) for update;
 if not found or b.status='cancelled' or b.updated_at is distinct from p_booking_stamp then raise exception 'Refresh booking'; end if;
 select * into i from public.bills where id=p_bill and booking_id=b.id and owner_id=auth.uid() for update;
 if not found or i.status<>'draft' or i.updated_at is distinct from p_stamp or i.total_amount is distinct from p_amount
  or p_amount is null or p_amount<0 or (i.snapshot#>>'{amounts,total}')::numeric is distinct from p_amount then raise exception 'Refresh and review the invoice amount'; end if;
 perform set_config('safarbook.issue',i.id::text,true);
 update public.bills set status='finalized',finalized_at=now(),bill_date=(now() at time zone 'Asia/Kolkata')::date,
  link_revoked=false,public_token=gen_random_uuid(),link_expires_at=now()+interval '30 days',updated_at=now(),
  audit_log=audit_log||jsonb_build_array(jsonb_build_object('action','finalized','by',auth.uid(),'at',now()))
  where id=i.id returning * into i;
 return i;
end $$;

create or replace function public.void_early_invoice_v7(p_booking uuid,p_bill uuid,p_number text,p_reason text,p_revision text)
returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare i public.bills; b public.bookings; v jsonb;
begin
 v:=public.booking_controls_v5(p_booking,'preview');
 if (v->>'fresh')::boolean is not true or v->>'revision' is distinct from p_revision then raise exception 'Sign in again and refresh review'; end if;
 select * into b from public.bookings where id=p_booking and owner_id=auth.uid() for update;
 if not found or b.status not in ('confirmed','ongoing') or b.journey_status not in ('not_started','in_progress') or b.actual_return_at is not null then raise exception 'Trip not eligible'; end if;
 select * into i from public.bills where id=p_bill and booking_id=b.id and owner_id=auth.uid() for update;
 if not found or i.invoice_kind<>'final' or i.status<>'finalized' or i.bill_number is distinct from trim(p_number)
   or length(trim(coalesce(p_reason,''))) not between 5 and 300 or i.replaces_bill_id is not null or i.replaced_by_bill_id is not null
   or exists(select 1 from public.invoice_adjustments where invoice_id=i.id)
   or exists(select 1 from public.payments where invoice_id=i.id) then raise exception 'Check invoice number, reason and linked financial records'; end if;
 perform set_config('safarbook.void',i.id::text,true);
 update public.bills set status='cancelled',link_revoked=true,public_token=gen_random_uuid(),updated_at=now(),
  audit_log=audit_log||jsonb_build_array(jsonb_build_object('action','void_early_invoice','by',auth.uid(),'at',now(),'reason',trim(p_reason))) where id=i.id;
 insert into public.audit_logs(owner_id,entity_type,entity_id,action,new_value,performed_by)
 values(auth.uid(),'booking',b.id,'void_early_invoice',jsonb_build_object('bill',i.bill_number,'reason',trim(p_reason),'amount',i.total_amount),auth.uid()::text);
 return i.id;
end $$;
revoke execute on function public.issue_invoice_v7(uuid,timestamptz,numeric,timestamptz),public.void_early_invoice_v7(uuid,uuid,text,text,text) from public,anon;
grant execute on function public.issue_invoice_v7(uuid,timestamptz,numeric,timestamptz),public.void_early_invoice_v7(uuid,uuid,text,text,text) to authenticated;
create or replace function public.get_public_bill(
  p_bill_id uuid,
  p_token uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_bill public.bills;
  v_booking_status text;
  v_payments jsonb;
begin
  if p_bill_id is null or p_token is null then
    return null;
  end if;

  select * into v_bill
  from public.bills
  where id = p_bill_id
    and public_token = p_token and not link_revoked and link_expires_at>now() and status in ('finalized','adjusted');

  if not found then
    return null;
  end if;

  select status into v_booking_status
  from public.bookings
  where id = v_bill.booking_id;

  if v_booking_status='cancelled' or (v_bill.invoice_kind='final' and v_booking_status is distinct from 'completed') then return null; end if;
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'receipt_number', p.receipt_number,
        'category', p.category,
        'allocation', p.allocation,
        'amount', p.amount,
        'mode', p.mode,
        'paid_on', p.paid_on,
        'paid_at', p.paid_at,
        'adjusts_bill', p.adjusts_bill,
        'reference', null,
        'is_advance', p.is_advance,
        'transaction_status', p.transaction_status,
        'note', null
      )
      order by p.paid_on asc, p.id asc
    ),
    '[]'::jsonb
  ) into v_payments
  from public.payments p
  where p.booking_id = v_bill.booking_id and p.owner_id=v_bill.owner_id
   and (case when v_bill.invoice_kind='booking_fee' then p.allocation='booking_fee'
      when exists(select 1 from public.bills x where x.booking_id=v_bill.booking_id and x.invoice_kind='booking_fee' and x.status in ('draft','finalized','adjusted')) then p.allocation<>'booking_fee'
      else true end);

  return jsonb_build_object(
    'bill', jsonb_build_object(
      'id', v_bill.id,
      'bill_number', v_bill.bill_number,
      'status', v_bill.status,
      'invoice_kind', v_bill.invoice_kind,
      'bill_date', v_bill.bill_date,
      'snapshot', v_bill.snapshot #- '{owner,bank_details}' #- '{owner,signature_path}' #- '{owner,logo_path}'
        #- '{owner,garage_location}' #- '{owner,alt_phone}' #- '{customer,alternate_phone}'
        #- '{vehicle,photo_path}' #- '{trip,note}' #- '{trip,journey_notes}',
      'total_amount', v_bill.total_amount,
      'finalized_at', v_bill.finalized_at
    ),
    'booking_status', coalesce(v_booking_status, 'confirmed'),
    'payments', v_payments
  );
end;
$$;

commit;
