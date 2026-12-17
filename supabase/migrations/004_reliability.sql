-- SafarBook reliability upgrade. Run after 003, as a single transaction.
begin;
set local search_path=public;
alter table bookings add column if not exists submission_key text;
create unique index if not exists booking_submission_v4 on bookings(owner_id,submission_key);
alter table expenses add column if not exists submission_key text;
create unique index if not exists expense_submission_v4 on expenses(owner_id,submission_key);
alter table bills add column if not exists link_expires_at timestamptz default (now()+interval '30 days');
alter table bills add column if not exists link_revoked boolean not null default false;
create index if not exists bookings_history_v4 on bookings(owner_id,start_at,id);
create index if not exists payments_dates_v4 on payments(owner_id,paid_on);
create index if not exists expenses_dates_v4 on expenses(owner_id,spent_on);
create index if not exists audit_entities_v4 on audit_logs(owner_id,entity_id,created_at);
-- Existing numbers are preserved. Seed above the highest generated suffix across years.
update profiles p set next_booking_seq=greatest(p.next_booking_seq,coalesce((
 select max(substring(booking_number from '-([0-9]{1,8})$')::int)+1 from bookings b
 where b.owner_id=p.id and b.booking_number ~ '-[0-9]{4}-[0-9]{1,8}$'),1));
-- Only correct historical refunds when both the original cancellation audit and the ledger agree.
with ledger as (
 select booking_id, sum(-amount) as paid from payments where category='refund' and transaction_status='completed'
 group by booking_id having count(*)=1
) update bookings b set refund_amount=l.paid from ledger l
where b.id=l.booking_id and b.status='cancelled' and b.refund_status='refunded'
and b.refund_amount=l.paid*2 and exists(
 select 1 from audit_logs a where a.entity_id=b.id and a.action='cancelled'
 and a.new_value->>'refund_amount'=l.paid::text);
-- Never silently overwrite ambiguous historical dates. See the read-only diagnostic query.
create or replace function public.app_schema_version() returns int language sql stable as $$ select 4 $$;
create or replace function public.record_payment_transaction(
  p_booking uuid,
  p_payload jsonb
) returns public.payments
language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.bookings;
  v_existing public.payments;
  v_payment public.payments;
  v_idemp text := nullif(trim(coalesce(p_payload->>'idempotency_key', '')), '');
  v_amt numeric(12,2) := round(coalesce((p_payload->>'amount')::numeric, 0), 2);
  v_category text := coalesce(nullif(trim(coalesce(p_payload->>'category', '')), ''), 'partial_payment');
  v_alloc text := coalesce(nullif(trim(coalesce(p_payload->>'allocation', '')), ''), 'fare');
  v_mode text := coalesce(nullif(trim(coalesce(p_payload->>'mode', '')), ''), 'cash');
  v_paid_on date := coalesce(nullif(p_payload->>'paid_on', '')::date, (now() at time zone 'Asia/Kolkata')::date);
  v_paid_at timestamptz := coalesce(nullif(p_payload->>'paid_at', '')::timestamptz, now());
  v_actor text := coalesce(nullif(trim(coalesce(p_payload->>'actor', '')), ''), auth.uid()::text);
  v_orig_id uuid := nullif(trim(coalesce(p_payload->>'original_transaction_id', '')), '')::uuid;
  v_invoice_id uuid := nullif(trim(coalesce(p_payload->>'invoice_id', '')), '')::uuid;
  v_adjusts boolean := coalesce((p_payload->>'adjusts_bill')::boolean, v_alloc = 'fare');
  v_is_adv boolean := coalesce((p_payload->>'is_advance')::boolean, v_category in ('adjustable_advance','booking_fee'));
  v_receipt text;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if v_amt = 0 then
    raise exception 'payment amount cannot be zero';
  end if;

  if v_idemp is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text || v_idemp,0));
    select * into v_existing
    from public.payments
    where owner_id = v_uid and idempotency_key = v_idemp
    limit 1;
    if found then
      if v_existing.booking_id<>p_booking or v_existing.amount<>v_amt or v_existing.category<>v_category
        or v_existing.allocation<>v_alloc or v_existing.mode<>v_mode or v_existing.original_transaction_id is distinct from v_orig_id then
        raise exception 'Payment key already used with different data';
      end if;
      return v_existing;
    end if;
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking and owner_id = v_uid
  for update;

  if not found then
    raise exception 'booking not found';
  end if;

  if v_invoice_id is not null and not exists(select 1 from public.bills where id=v_invoice_id and booking_id=p_booking and owner_id=v_uid)
    then raise exception 'Invoice does not match booking'; end if;
  if (v_category in ('refund','reversal')) <> (v_amt<0) or v_amt::text in ('NaN','Infinity','-Infinity')
    then raise exception 'Invalid payment direction'; end if;
  if v_category='reversal' then
    if not exists(select 1 from public.payments where id=v_orig_id and booking_id=p_booking and owner_id=v_uid
      and transaction_status='completed' and amount=-v_amt and allocation=v_alloc and category not in ('refund','reversal'))
    then raise exception 'Payment is already reversed or invalid'; end if;
  elsif v_orig_id is not null then raise exception 'Invalid original payment';
  end if;
  if v_booking.status='cancelled' and v_category<>'refund' then raise exception 'Cancelled booking'; end if;
  if v_category='booking_fee' and v_alloc<>'booking_fee' then raise exception 'Invalid fee allocation';end if;
  if v_amt<0 and -v_amt > (select coalesce(sum(amount),0) from public.payments where booking_id=p_booking
      and transaction_status='completed' and category<>'reversal')
      - (case when v_booking.status='cancelled' then v_booking.retained_advance+v_booking.retained_booking_fee else 0 end)
    then raise exception 'Refund exceeds available receipts'; end if;
  v_receipt := public.allocate_receipt_number(v_paid_on);

  insert into public.payments (
    owner_id,
    booking_id,
    customer_id,
    invoice_id,
    receipt_number,
    category,
    allocation,
    amount,
    mode,
    paid_on,
    paid_at,
    reference,
    note,
    adjusts_bill,
    is_advance,
    transaction_status,
    original_transaction_id,
    idempotency_key,
    recorded_by
  ) values (
    v_uid,
    p_booking,
    v_booking.customer_id,
    v_invoice_id,
    v_receipt,
    v_category,
    v_alloc,
    v_amt,
    v_mode,
    v_paid_on,
    v_paid_at,
    nullif(trim(coalesce(p_payload->>'reference', '')), ''),
    nullif(trim(coalesce(p_payload->>'note', '')), ''),
    v_adjusts,
    v_is_adv,
    'completed',
    v_orig_id,
    v_idemp,
    v_actor
  )
  returning * into v_payment;

  if v_category = 'reversal' and v_orig_id is not null then
    update public.payments
    set transaction_status = 'reversed'
    where id = v_orig_id and owner_id = v_uid and booking_id = p_booking;
  end if;

  if v_category = 'refund' then
    update public.bookings
    set refund_amount = case when status='cancelled' then refund_amount else refund_amount + abs(v_amt) end,
        refund_method = v_mode,
        refund_reference = v_payment.reference,
        refund_status = case when status='cancelled' and
            (select coalesce(sum(amount),0) from public.payments where booking_id=p_booking and transaction_status='completed' and category<>'reversal')
            > retained_advance+retained_booking_fee then 'partial' else 'refunded' end,
        updated_at = now()
    where id = p_booking and owner_id = v_uid;
  end if;

  update public.bills
  set updated_at = now(),
      audit_log = audit_log || jsonb_build_array(
        jsonb_build_object(
          'action', case when v_amt < 0 then v_category else 'payment_added' end,
          'receipt_number', v_receipt,
          'category', v_category,
          'allocation', v_alloc,
          'amount', v_amt,
          'mode', v_mode,
          'reference', v_payment.reference,
          'paid_on', v_paid_on,
          'by', v_actor,
          'at', now()
        )
      )
  where booking_id = p_booking
    and owner_id = v_uid
    and status in ('draft','finalized','adjusted');

  insert into public.audit_logs (
    owner_id, entity_type, entity_id, action, new_value, reason, performed_by
  ) values (
    v_uid,
    'payment',
    v_payment.id,
    v_category,
    jsonb_build_object(
      'booking_id', p_booking,
      'receipt_number', v_receipt,
      'amount', v_amt,
      'allocation', v_alloc,
      'mode', v_mode
    ),
    v_payment.note,
    v_actor
  );

  return v_payment;
end;
$$;

-- 11. Cancellation + Retention / Refund + Slot Release + Audit RPC
create or replace function public.cancel_booking_with_settlement(
  p_booking uuid,
  p_payload jsonb
) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.bookings;
  v_actor text := coalesce(nullif(trim(coalesce(p_payload->>'actor', '')), ''), auth.uid()::text);
  v_reason text := nullif(trim(coalesce(p_payload->>'cancel_reason', '')), '');
  v_ret_fee numeric(12,2) := greatest(0, round(coalesce((p_payload->>'retained_booking_fee')::numeric, 0), 2));
  v_ret_adv numeric(12,2) := greatest(0, round(coalesce((p_payload->>'retained_advance')::numeric, 0), 2));
  v_refund numeric(12,2) := greatest(0, round(coalesce((p_payload->>'refund_amount')::numeric, 0), 2));
  v_refund_mode text := nullif(trim(coalesce(p_payload->>'refund_method', '')), '');
  v_refund_ref text := nullif(trim(coalesce(p_payload->>'refund_reference', '')), '');
  v_refund_status text := coalesce(nullif(trim(coalesce(p_payload->>'refund_status', '')), ''), 'none');
  v_cancel_at timestamptz := coalesce(nullif(p_payload->>'cancelled_at', '')::timestamptz, now());
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking and owner_id = v_uid
  for update;

  if not found then
    raise exception 'booking not found';
  end if;

  if v_booking.status='cancelled' then
    if v_booking.refund_amount=v_refund and v_booking.retained_advance=v_ret_adv and v_booking.retained_booking_fee=v_ret_fee
      then return jsonb_build_object('booking_id',p_booking,'status','cancelled'); end if;
    raise exception 'Already cancelled';
  end if;
  if v_ret_adv+v_ret_fee+v_refund <> (select coalesce(sum(amount),0) from public.payments
    where booking_id=p_booking and transaction_status='completed' and category<>'reversal') then
    raise exception 'Retained amounts and refund must equal net receipts';
  end if;
  if v_refund>0 and v_refund_status not in ('due','refunded') then raise exception 'Invalid refund status'; end if;
  update public.bookings
  set status = 'cancelled',
      booking_status = 'cancelled',
      journey_status = 'cancelled',
      cancelled_at = v_cancel_at,
      cancel_reason = v_reason,
      retained_booking_fee = v_ret_fee,
      retained_advance = v_ret_adv,
      refund_amount = v_refund,
      refund_method = v_refund_mode,
      refund_reference = v_refund_ref,
      refund_status = v_refund_status,
      updated_at = now()
  where id = p_booking and owner_id = v_uid
  returning * into v_booking;

  update public.booking_vehicles
  set status = 'cancelled'
  where booking_id = p_booking and owner_id = v_uid;

  if v_refund > 0 and v_refund_status = 'refunded' then
    perform public.record_payment_transaction(
      p_booking,
      jsonb_build_object(
        'amount', -v_refund,
        'category', 'refund',
        'allocation', 'fare',
        'mode', coalesce(v_refund_mode, 'cash'),
        'reference', v_refund_ref,
        'note', coalesce(v_reason, 'Cancellation refund'),
        'adjusts_bill', true,
        'is_advance', false,
        'idempotency_key', nullif(trim(coalesce(p_payload->>'refund_idempotency_key', '')), ''),
        'actor', v_actor
      )
    );
  end if;

  update public.bills
  set status = 'cancelled',
      updated_at = now(),
      audit_log = audit_log || jsonb_build_array(
        jsonb_build_object('action', 'cancelled', 'reason', v_reason, 'by', v_actor, 'at', now())
      )
  where booking_id = p_booking
    and owner_id = v_uid
    and status in ('draft');

  insert into public.audit_logs (
    owner_id, entity_type, entity_id, action, new_value, reason, performed_by
  ) values (
    v_uid,
    'booking',
    p_booking,
    'cancelled',
    jsonb_build_object(
      'retained_booking_fee', v_ret_fee,
      'retained_advance', v_ret_adv,
      'refund_amount', v_refund,
      'refund_status', v_refund_status
    ),
    v_reason,
    v_actor
  );

  return jsonb_build_object('booking_id', v_booking.id, 'status', 'cancelled');
end;
$$;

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
    and public_token = p_token and not link_revoked and link_expires_at>now() and status<>'replaced';

  if not found then
    return null;
  end if;

  select status into v_booking_status
  from public.bookings
  where id = v_bill.booking_id;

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

-- Always synchronize assignments, even for direct reschedules and lifecycle transitions.
create or replace function public.sync_trip_assignments() returns trigger
language plpgsql set search_path=public as $$
declare st text := case when new.status='cancelled' then 'cancelled' when new.status='enquiry' then 'draft' else 'confirmed' end;
begin
  if tg_op='UPDATE' and old.vehicle_id<>new.vehicle_id then
    delete from booking_vehicles where booking_id=new.id and vehicle_id=old.vehicle_id;
  end if;
  update booking_vehicles set assigned_start_at=new.start_at, assigned_end_at=new.end_at,status=st
    where booking_id=new.id and owner_id=new.owner_id;
  insert into booking_vehicles(owner_id,booking_id,vehicle_id,assigned_start_at,assigned_end_at,status,vehicle_snapshot)
    select new.owner_id,new.id,v.id,new.start_at,new.end_at,st,
      jsonb_build_object('name',v.name,'reg_number',v.reg_number,'color',v.color,'fuel_type',v.fuel_type,'seats',v.seats)
    from vehicles v where v.id=new.vehicle_id and v.owner_id=new.owner_id
    on conflict(booking_id,vehicle_id) do nothing;
  return new;
end $$;
drop trigger if exists trip_slots_v4 on bookings;
create trigger trip_slots_v4 after insert or update of vehicle_id,start_at,end_at,status on bookings
  for each row execute function public.sync_trip_assignments();
-- Fail the upgrade if existing conflicts would require guessing which customer owns a car.
update bookings b set start_at=b.start_at where not exists (
 select 1 from booking_vehicles x where x.booking_id=b.id and x.vehicle_id=b.vehicle_id
) or exists(select 1 from booking_vehicles x where x.booking_id=b.id and
 (x.assigned_start_at<>b.start_at or x.assigned_end_at<>b.end_at or
 x.status<>case when b.status='cancelled' then 'cancelled' when b.status='enquiry' then 'draft' else 'confirmed' end));
create or replace function public.save_trip_v4(p_input jsonb)
returns jsonb language plpgsql security invoker set search_path=public as $$
declare
 u uuid:=auth.uid(); eid uuid:=nullif(p_input->>'editId','')::uuid;
 k text:=nullif(trim(p_input->>'idempotencyKey'),'');
 r jsonb:=p_input->'bookingRow'; c jsonb:=p_input#>'{customerLookupData,newCustomer}';
 b bookings; prev bookings; cust customers; ids uuid[]; v uuid; p jsonb; i int:=0; n text;
begin
 if u is null or k is null or (r->>'owner_id')::uuid is distinct from u then raise exception 'Invalid owner or key'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||k,1));
 if eid is null then
  select * into prev from bookings where owner_id=u and submission_key=k;
  if found then
   if prev.start_at is distinct from (r->>'start_at')::timestamptz or prev.vehicle_id is distinct from (r->>'vehicle_id')::uuid
     then raise exception 'Booking already saved. Refresh before changing it.'; end if;
   select * into cust from customers where id=prev.customer_id;
   return jsonb_build_object('booking',to_jsonb(prev),'customer',to_jsonb(cust));
  end if;
 else
  select * into prev from bookings where id=eid and owner_id=u for update;
  if not found or prev.status in ('completed','cancelled') then raise exception 'Booking unavailable for editing'; end if;
  if p_input->>'version' is not null and prev.updated_at<>(p_input->>'version')::timestamptz then
    raise exception 'Booking changed on another device. Refresh before editing.'; end if;
  if prev.status='ongoing' and r->>'status'<>'ongoing' then raise exception 'Trip already started'; end if;
 end if;
 if c is not null and c<>'null'::jsonb then
  if nullif(trim(c->>'name'),'') is null then raise exception 'Customer name required'; end if;
  insert into customers(owner_id,name,phone,alternate_phone,address,notes,gstin)
    values(u,c->>'name',c->>'phone',c->>'alternate_phone',c->>'address',c->>'notes',c->>'gstin') returning * into cust;
 else
  select * into cust from customers where owner_id=u and id=(r->>'customer_id')::uuid;
  if not found then raise exception 'Customer not found'; end if;
 end if;
 select * into b from jsonb_populate_record(prev,r || jsonb_build_object('customer_id',cust.id));
 select array_agg(distinct id order by id) into ids from
   (select value::uuid as id from jsonb_array_elements_text(p_input->'vehicleIds') union select b.vehicle_id) a;
 if (select count(*) from vehicles where owner_id=u and id=any(ids) and (active or id=prev.vehicle_id or exists(
     select 1 from booking_vehicles x where x.booking_id=eid and x.vehicle_id=vehicles.id)))<>cardinality(ids) then raise exception 'Vehicle unavailable'; end if;
 if b.status not in ('confirmed','enquiry') and not (eid is not null and prev.status='ongoing' and b.status='ongoing') then raise exception 'Invalid booking status'; end if;
 if b.status='enquiry' and (jsonb_array_length(p_input->'initialPayments')>0 or exists(select 1 from payments where booking_id=eid))
  then raise exception 'Confirm the booking before collecting money'; end if;
 b.booking_status:=case when b.status='enquiry' then 'draft' else 'confirmed' end;
 b.journey_status:=case when b.status='ongoing' then 'in_progress' else 'not_started' end;
 if b.estimated_fare::text='NaN' or b.estimated_km::text='NaN' or b.base_price::text='NaN' or b.gst_rate::text='NaN' or
    b.driver_charge::text='NaN' or b.other_charge::text='NaN' or b.extra_km_charges::text='NaN' or b.waiting_charges::text='NaN'
    or b.discount::text='NaN' or b.toll::text='NaN' or b.parking::text='NaN' or b.night_halt::text='NaN' then raise exception 'Invalid fare';end if;
 if (select coalesce(sum((value->>'amount')::numeric),0) from jsonb_array_elements(p_input->'initialPayments') where value->>'allocation'='booking_fee')>b.booking_fee then raise exception 'Booking fee exceeded';end if;
 if b.discount_type='percentage' and b.discount_value>100 or b.discount_value::text='NaN' or
   b.fixed_price::text='NaN' or b.rate::text='NaN' or b.booking_fee::text='NaN' or trim(b.pickup)='' then raise exception 'Invalid pricing or pickup'; end if;
 if eid is null then
  loop
   n:=allocate_booking_number(b.booking_date);
   exit when not exists(select 1 from bookings where owner_id=u and booking_number=n);
  end loop;
  insert into bookings(owner_id,submission_key,booking_number,booking_date,vehicle_id,customer_id,created_at,start_at,end_at,return_time_known,pickup,drop_place,vehicle_start_location,via_stops,trip_type,journey_type,distance_input_mode,one_way_distance,repositioning_km,status,booking_status,journey_status,fare_type,rate,min_km,base_price,free_km,fixed_price,estimated_km,chargeable_distance,estimated_fare,booking_fee,pricing_snapshot,driver_charge,toll,waiting_charges,extra_km_charges,parking,night_halt,other_charge_name,other_charge,discount,discount_type,discount_value,gst_enabled,gst_rate,gst_type,payment_due_date,note) values(u,k,n,b.booking_date,b.vehicle_id,b.customer_id,b.created_at,b.start_at,b.end_at,b.return_time_known,b.pickup,b.drop_place,b.vehicle_start_location,b.via_stops,b.trip_type,b.journey_type,b.distance_input_mode,b.one_way_distance,b.repositioning_km,b.status,b.booking_status,b.journey_status,b.fare_type,b.rate,b.min_km,b.base_price,b.free_km,b.fixed_price,b.estimated_km,b.chargeable_distance,b.estimated_fare,b.booking_fee,b.pricing_snapshot,b.driver_charge,b.toll,b.waiting_charges,b.extra_km_charges,b.parking,b.night_halt,b.other_charge_name,b.other_charge,b.discount,b.discount_type,b.discount_value,b.gst_enabled,b.gst_rate,b.gst_type,b.payment_due_date,b.note) returning * into b;
 else
  delete from booking_vehicles where booking_id=eid and not(vehicle_id=any(ids));
  update bookings set booking_date=b.booking_date,
    vehicle_id=b.vehicle_id,
    customer_id=b.customer_id,
    created_at=b.created_at,
    start_at=b.start_at,
    end_at=b.end_at,
    return_time_known=b.return_time_known,
    pickup=b.pickup,
    drop_place=b.drop_place,
    vehicle_start_location=b.vehicle_start_location,
    via_stops=b.via_stops,
    trip_type=b.trip_type,
    journey_type=b.journey_type,
    distance_input_mode=b.distance_input_mode,
    one_way_distance=b.one_way_distance,
    repositioning_km=b.repositioning_km,
    status=b.status,
    booking_status=b.booking_status,
    journey_status=b.journey_status,
    fare_type=b.fare_type,
    rate=b.rate,
    min_km=b.min_km,
    base_price=b.base_price,
    free_km=b.free_km,
    fixed_price=b.fixed_price,
    estimated_km=b.estimated_km,
    chargeable_distance=b.chargeable_distance,
    estimated_fare=b.estimated_fare,
    booking_fee=b.booking_fee,
    pricing_snapshot=b.pricing_snapshot,
    driver_charge=b.driver_charge,
    toll=b.toll,
    waiting_charges=b.waiting_charges,
    extra_km_charges=b.extra_km_charges,
    parking=b.parking,
    night_halt=b.night_halt,
    other_charge_name=b.other_charge_name,
    other_charge=b.other_charge,
    discount=b.discount,
    discount_type=b.discount_type,
    discount_value=b.discount_value,
    gst_enabled=b.gst_enabled,
    gst_rate=b.gst_rate,
    gst_type=b.gst_type,
    payment_due_date=b.payment_due_date,
    note=b.note,updated_at=now() where id=eid and owner_id=u returning * into b;
  -- Never let a stale draft link describe a changed schedule.
  update bills set link_revoked=true where booking_id=eid and status='draft';
 end if;
 foreach v in array ids loop
  insert into booking_vehicles(owner_id,booking_id,vehicle_id,vehicle_snapshot,assigned_start_at,assigned_end_at,pricing_snapshot,status)
   select u,b.id,v,jsonb_build_object('name',a.name,'reg_number',a.reg_number,'color',a.color,'fuel_type',a.fuel_type,'seats',a.seats),
     b.start_at,b.end_at,b.pricing_snapshot,b.booking_status from vehicles a where a.id=v
   on conflict(booking_id,vehicle_id) do update set pricing_snapshot=excluded.pricing_snapshot,
     vehicle_snapshot=excluded.vehicle_snapshot, assigned_start_at=excluded.assigned_start_at,assigned_end_at=excluded.assigned_end_at,status=excluded.status;
 end loop;
 for p in select value from jsonb_array_elements(p_input->'initialPayments') loop
   if p->>'category' not in ('booking_fee','adjustable_advance') or (p->>'amount')::numeric<=0 then raise exception 'Invalid advance'; end if;
   perform record_payment_transaction(b.id,p || jsonb_build_object('paid_on',p->>'paidOn','is_advance',true,
     'adjusts_bill',p->>'adjustsBill','idempotency_key',k||'-pay-'||i));
   i:=i+1;
 end loop;
 insert into audit_logs(owner_id,entity_type,entity_id,action,new_value,performed_by)
  values(u,'booking',b.id,case when eid is not null then 'booking_updated' when b.status='enquiry' then 'draft_saved' else 'booking_confirmed' end,
   jsonb_build_object('booking_number',b.booking_number,'vehicle_ids',ids,'estimated_fare',b.estimated_fare),u::text);
 return jsonb_build_object('booking',to_jsonb(b),'customer',to_jsonb(cust));
end $$;
revoke execute on function public.save_trip_v4(jsonb) from public;
grant execute on function public.save_trip_v4(jsonb) to authenticated;
-- Queue replay for existing bookings is serialized by the booking row and a durable request ID.
create table if not exists public.trip_requests (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  request_id text not null, booking_id uuid not null, operation text not null, created_at timestamptz default now(),
  primary key(owner_id,request_id));
alter table trip_requests enable row level security;
drop policy if exists own_requests on trip_requests;
create policy own_requests on trip_requests for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
grant select,insert on trip_requests to authenticated;
create or replace function public.trip_action_v4(p_booking uuid,p_action text,p_data jsonb,p_key text,p_version timestamptz default null)
returns void language plpgsql security invoker set search_path=public as $$
declare b bookings; u uuid:=auth.uid();
begin
 if u is null or coalesce(p_key,'')='' then raise exception 'Missing request'; end if;
 select * into b from bookings where id=p_booking and owner_id=u for update;
 if not found then raise exception 'Booking unavailable'; end if;
 if exists(select 1 from trip_requests where owner_id=u and request_id=p_key and operation=p_action and booking_id=p_booking) then return; end if;
 if p_version is not null and b.updated_at<>p_version then raise exception 'Booking changed. Review current dates before retrying.';end if;
 if b.status='cancelled' then raise exception 'Already cancelled'; end if;
 insert into trip_requests(owner_id,request_id,booking_id,operation) values(u,p_key,p_booking,p_action);
 if p_action='start' and b.status='confirmed' then
   update bookings set status='ongoing',journey_status='in_progress',started_at=(p_data->>'started_at')::timestamptz,
   actual_start_at=(p_data->>'started_at')::timestamptz,start_odo=(p_data->>'start_odo')::numeric,
   journey_start_location=p_data->>'journey_start_location',journey_notes=p_data->>'journey_notes',updated_at=now()
   where id=p_booking;
 elsif p_action='reschedule' and b.status in ('confirmed','enquiry') then
   update bookings set start_at=(p_data->>'start_at')::timestamptz,end_at=(p_data->>'end_at')::timestamptz,
   return_time_known=(p_data->>'return_time_known')::boolean,updated_at=now() where id=p_booking;
   update bills set link_revoked=true where booking_id=p_booking and status='draft';
 elsif p_action='cancel' then
   perform cancel_booking_with_settlement(p_booking,p_data);
 elsif p_action='settle' and b.status in ('confirmed','ongoing') then
   perform complete_booking_settlement(p_booking,p_data);
   if not coalesce((p_data->>'create_bill')::boolean,false) then
      update bills set link_revoked=true where booking_id=p_booking and status='draft';
   end if;
 else raise exception 'This action is no longer valid. Refresh your booking.';end if;
 if p_action in ('start','reschedule') then
   insert into audit_logs(owner_id,entity_type,entity_id,action,new_value,performed_by) values(u,'booking',p_booking,p_action,p_data,u::text);
 end if;
end $$;
revoke execute on function public.trip_action_v4(uuid,text,jsonb,text,timestamptz) from public;
grant execute on function public.trip_action_v4(uuid,text,jsonb,text,timestamptz) to authenticated;

-- Recalculate only the change in recoverable costs. Ignore duplicate expense inserts.
create or replace function public.expense_recovery_v4() returns trigger language plpgsql set search_path=public as $$
begin
 if current_setting('safarbook.restore',true)='on' then return null; end if;
 if tg_op<>'INSERT' and old.recovered_charge_applied and old.booking_id is not null then
   update bookings set other_charge=greatest(0,other_charge-old.amount),updated_at=now()
     where id=old.booking_id and owner_id=old.owner_id;
 end if;
 if tg_op<>'DELETE' and new.recoverable_from_customer and new.booking_id is not null then
   update bookings set other_charge=other_charge+new.amount,other_charge_name=coalesce(other_charge_name,'Trip expenses'),updated_at=now()
    where id=new.booking_id and owner_id=new.owner_id and status not in ('completed','cancelled');
   if not found then raise exception 'Select an open booking to recover this expense'; end if;
 end if;
 return null;
end $$;
create or replace function public.check_expense_v4() returns trigger language plpgsql set search_path=public as $$
begin
 if new.booking_id is not null and not exists(select 1 from bookings where id=new.booking_id and owner_id=new.owner_id) then raise exception 'Invalid booking';end if;
 new.recovered_charge_applied:=new.recoverable_from_customer and new.booking_id is not null;
 return new;
end $$;
drop trigger if exists expense_check_v4 on expenses;
create trigger expense_check_v4 before insert or update on expenses for each row execute function check_expense_v4();
drop trigger if exists expense_recovery_v4 on expenses;
create trigger expense_recovery_v4 after insert or update or delete on expenses for each row execute function expense_recovery_v4();
revoke update,delete on audit_logs from authenticated,anon,public;
create or replace function public.manage_bill_link_v4(p_bill uuid,p_revoke boolean)
returns bills language plpgsql security invoker set search_path=public as $$
declare r bills;
begin
 update bills set public_token=gen_random_uuid(),link_revoked=p_revoke,link_expires_at=now()+interval '30 days'
 where id=p_bill and owner_id=auth.uid() and status<>'replaced' returning * into r;
 if not found then raise exception 'Bill unavailable';end if;
 return r;
end $$;
-- Single-statement snapshot under the caller's RLS policies.
create or replace function public.export_owner_v4() returns jsonb language sql stable security invoker set search_path=public as $$
select jsonb_build_object(
'profiles',coalesce((select jsonb_agg(x) from public.profiles x where id=auth.uid()),'[]'),
'vehicles',coalesce((select jsonb_agg(x) from public.vehicles x where owner_id=auth.uid()),'[]'),
'customers',coalesce((select jsonb_agg(x) from public.customers x where owner_id=auth.uid()),'[]'),
'routes',coalesce((select jsonb_agg(x) from public.routes x where owner_id=auth.uid()),'[]'),
'bookings',coalesce((select jsonb_agg(x) from public.bookings x where owner_id=auth.uid()),'[]'),
'booking_vehicles',coalesce((select jsonb_agg(x) from public.booking_vehicles x where owner_id=auth.uid()),'[]'),
'bill_sequences',coalesce((select jsonb_agg(x) from public.bill_sequences x where owner_id=auth.uid()),'[]'),
'receipt_sequences',coalesce((select jsonb_agg(x) from public.receipt_sequences x where owner_id=auth.uid()),'[]'),
'bills',coalesce((select jsonb_agg(x) from public.bills x where owner_id=auth.uid()),'[]'),
'payments',coalesce((select jsonb_agg(x) from public.payments x where owner_id=auth.uid()),'[]'),
'expenses',coalesce((select jsonb_agg(x) from public.expenses x where owner_id=auth.uid()),'[]'),
'invoice_adjustments',coalesce((select jsonb_agg(x) from public.invoice_adjustments x where owner_id=auth.uid()),'[]'),
'audit_logs',coalesce((select jsonb_agg(x) from public.audit_logs x where owner_id=auth.uid()),'[]')
);
$$;
-- Only missing records are inserted. Supplied owner IDs are checked by RLS.
create or replace function public.restore_owner_v4(p_tables jsonb) returns integer
language plpgsql security invoker set search_path=public as $$
declare u uuid:=auth.uid();n int:=0;changes int;tab text;
begin
 if u is null or p_tables#>>'{profiles,0,id}' is distinct from u::text then raise exception 'Wrong account';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,5));
 foreach tab in array array['profiles','vehicles','customers','routes','bookings','booking_vehicles','bill_sequences','receipt_sequences','bills','payments','expenses','invoice_adjustments','audit_logs'] loop
   if jsonb_typeof(p_tables->tab) is distinct from 'array' then raise exception 'Missing table %', tab;end if;
   if exists(select 1 from jsonb_array_elements(p_tables->tab) x where
       x->>(case when tab='profiles' then 'id' else 'owner_id' end) is distinct from u::text)
     then raise exception 'Wrong account in %',tab;end if;
   if tab in ('bill_sequences','receipt_sequences') then
      execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I,$1)
         on conflict(owner_id,fy) do update set last_seq=greatest(%I.last_seq,excluded.last_seq)',tab,tab,tab) using p_tables->tab;
   elsif tab='booking_vehicles' then
      execute 'insert into booking_vehicles select * from jsonb_populate_recordset(null::public.booking_vehicles,$1)
          on conflict (booking_id,vehicle_id) do nothing' using p_tables->tab;
   elsif tab='expenses' then
      -- The saved booking total already includes recovered costs.
      perform set_config('safarbook.restore','on',true);
      insert into expenses select * from jsonb_populate_recordset(null::public.expenses,p_tables->tab) on conflict(id) do nothing;
      get diagnostics changes=row_count;n:=n+changes;
      perform set_config('safarbook.restore','off',true);continue;
   elsif tab='bills' then
      insert into bills select * from jsonb_populate_recordset(null::public.bills,
       coalesce((select jsonb_agg(x||jsonb_build_object('public_token',gen_random_uuid(),'link_revoked',true)) from jsonb_array_elements(p_tables->tab) x),'[]')) on conflict(id) do nothing;
   else
      execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I,$1) on conflict(id) do nothing',tab,tab) using p_tables->tab;
   end if;
   get diagnostics changes=row_count;n:=n+changes;
 end loop;
 update profiles set next_booking_seq=greatest(next_booking_seq,(p_tables#>>'{profiles,0,next_booking_seq}')::int),
   next_bill_no=greatest(next_bill_no,(p_tables#>>'{profiles,0,next_bill_no}')::int) where id=u;
 insert into audit_logs(owner_id,entity_type,entity_id,action,new_value) values(u,'profile',u,'backup_merge',jsonb_build_object('rows',n));
 return n;
end $$;
revoke execute on function public.restore_owner_v4(jsonb),public.export_owner_v4() from public;
grant execute on function public.restore_owner_v4(jsonb),public.export_owner_v4() to authenticated;

-- Preserve financial history. Unpaid bookings and unissued draft documents can still be removed.
create or replace function public.protect_sales_v4() returns trigger language plpgsql set search_path=public as $$
begin
 if auth.uid() is null then return old; end if;
 if tg_table_name='bookings' then
   if exists(select 1 from payments where booking_id=old.id)
    or exists(select 1 from bills where booking_id=old.id and status not in ('cancelled','draft'))
    or exists(select 1 from expenses where booking_id=old.id) then
      raise exception 'This booking has financial records. Cancel it to keep the ledger intact.';
   end if;
 elsif old.status not in ('draft','cancelled') then
   raise exception 'Issued invoices must be revised instead of deleted.';
 end if;
 return old;
end $$;
drop trigger if exists keep_booking_v4 on bookings;
create trigger keep_booking_v4 before delete on bookings for each row execute function protect_sales_v4();
drop trigger if exists keep_bill_v4 on bills;
create trigger keep_bill_v4 before delete on bills for each row execute function protect_sales_v4();
revoke delete on payments from authenticated,anon,public;
-- Exclude a separately invoiced fee from the final trip invoice. Never edit an issued bill.
create or replace function public.split_fee_v4() returns trigger language plpgsql set search_path=public as $$
declare fee numeric;
begin
 if (new.status<>'draft' and not (tg_op='UPDATE' and old.status='draft' and new.status='finalized')) or current_setting('safarbook.restore',true)='on' then return new; end if;
 if new.snapshot#>>'{amounts,total}' is not null then
   new.total_amount:=(new.snapshot#>>'{amounts,total}')::numeric;
 end if;
 if new.invoice_kind='booking_fee' then
   if exists(select 1 from bills where booking_id=new.booking_id and invoice_kind='final' and status in ('finalized','adjusted')
      and coalesce((snapshot#>>'{amounts,booking_fee}')::numeric,0)>0) then
      raise exception 'The fee is already included on the issued bill.';
   end if;
 elsif exists(select 1 from bills where booking_id=new.booking_id and invoice_kind='booking_fee' and status in ('draft','finalized','adjusted')) then
   fee:=coalesce((new.snapshot#>>'{amounts,booking_fee}')::numeric,0);
   if fee>0 then
    new.total_amount:=greatest(0,new.total_amount-fee);
    new.snapshot:=jsonb_set(jsonb_set(jsonb_set(new.snapshot,'{amounts,total}',to_jsonb(new.total_amount)),
      '{amounts,booking_fee}','0'),'{trip,booking_fee}','0');
   end if;
 end if;
 return new;
end $$;
drop trigger if exists split_fee_v4 on bills;
create trigger split_fee_v4 before insert or update of snapshot on bills for each row execute function split_fee_v4();
create or replace function public.refresh_split_v4() returns trigger language plpgsql set search_path=public as $$
begin
 if new.invoice_kind='booking_fee' and new.status in ('draft','finalized','adjusted') then
   update bills set snapshot=snapshot where booking_id=new.booking_id and status='draft' and invoice_kind='final';
 end if;
 return null;
end $$;
drop trigger if exists refresh_split_v4 on bills;
create trigger refresh_split_v4 after insert on bills for each row execute function refresh_split_v4();
commit;
