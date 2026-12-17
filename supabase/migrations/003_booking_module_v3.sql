-- SafarBook v3: Safe Booking, Journey, Payment Transaction, Invoice Adjustment & Audit Log Migration
-- Run once or re-run safely in Supabase Dashboard > SQL Editor after schema.sql and 002_v2.sql.
-- Never removes existing data. Preserves owner_id = auth.uid() RLS.

-- 1. Profiles: optional multi-vehicle flag & sequence/prefix settings
alter table public.profiles
  add column if not exists allow_multi_vehicle boolean not null default false,
  add column if not exists booking_prefix text not null default 'BK',
  add column if not exists invoice_prefix text not null default 'ATT',
  add column if not exists next_booking_seq integer not null default 1 check (next_booking_seq >= 1);

-- 2. Customers: alternate phone, notes & updated timestamp
alter table public.customers
  add column if not exists alternate_phone text,
  add column if not exists notes text,
  add column if not exists updated_at timestamptz not null default now();

-- 3. Bookings: independent statuses, dates/times, route stops, discounts, booking fee & cancellation accounting
alter table public.bookings
  add column if not exists booking_number text,
  add column if not exists booking_date date,
  add column if not exists journey_type text not null default 'two_way'
    check (journey_type in ('local','one_way','two_way')),
  add column if not exists return_time_known boolean not null default true,
  add column if not exists vehicle_start_location text,
  add column if not exists via_stops jsonb not null default '[]'::jsonb,
  add column if not exists distance_input_mode text not null default 'one_way'
    check (distance_input_mode in ('one_way','total')),
  add column if not exists one_way_distance numeric(10,1) not null default 0 check (one_way_distance >= 0),
  add column if not exists repositioning_km numeric(10,1) not null default 0 check (repositioning_km >= 0),
  add column if not exists extra_km numeric(10,1) not null default 0 check (extra_km >= 0),
  add column if not exists extra_km_charges numeric(12,2) not null default 0 check (extra_km_charges >= 0),
  add column if not exists waiting_charges numeric(12,2) not null default 0 check (waiting_charges >= 0),
  add column if not exists discount_type text not null default 'fixed'
    check (discount_type in ('fixed','percentage')),
  add column if not exists discount_value numeric(12,2) not null default 0 check (discount_value >= 0),
  add column if not exists pricing_snapshot jsonb,
  add column if not exists estimated_fare numeric(12,2) not null default 0 check (estimated_fare >= 0),
  add column if not exists final_approved_fare numeric(12,2) check (final_approved_fare is null or final_approved_fare >= 0),
  add column if not exists booking_fee numeric(12,2) not null default 0 check (booking_fee >= 0),
  add column if not exists booking_status text not null default 'confirmed'
    check (booking_status in ('draft','confirmed','cancelled')),
  add column if not exists journey_status text not null default 'not_started'
    check (journey_status in ('not_started','in_progress','completed','cancelled')),
  add column if not exists actual_start_at timestamptz,
  add column if not exists actual_return_at timestamptz,
  add column if not exists actual_distance numeric(10,1) check (actual_distance is null or actual_distance >= 0),
  add column if not exists chargeable_distance numeric(10,1) check (chargeable_distance is null or chargeable_distance >= 0),
  add column if not exists journey_start_location text,
  add column if not exists journey_notes text,
  add column if not exists payment_due_date date,
  add column if not exists retained_booking_fee numeric(12,2) not null default 0 check (retained_booking_fee >= 0),
  add column if not exists retained_advance numeric(12,2) not null default 0 check (retained_advance >= 0),
  add column if not exists refund_amount numeric(12,2) not null default 0 check (refund_amount >= 0),
  add column if not exists refund_method text,
  add column if not exists refund_reference text,
  add column if not exists refund_status text not null default 'none'
    check (refund_status in ('none','due','partial','refunded')),
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists bookings_owner_booking_number_idx
  on public.bookings (owner_id, booking_number)
  where booking_number is not null;

-- Backfill existing bookings safely without modifying financial totals
update public.bookings
set
  booking_date = coalesce(booking_date, (created_at at time zone 'Asia/Kolkata')::date),
  journey_type = case
    when trip_type = 'one_way' then 'one_way'
    else coalesce(nullif(journey_type, ''), 'two_way')
  end,
  booking_status = case
    when status = 'cancelled' then 'cancelled'
    when status = 'enquiry' then 'draft'
    else 'confirmed'
  end,
  journey_status = case
    when status = 'cancelled' then 'cancelled'
    when status = 'completed' then 'completed'
    when status = 'ongoing' then 'in_progress'
    else 'not_started'
  end,
  actual_start_at = coalesce(actual_start_at, started_at),
  actual_return_at = coalesce(actual_return_at, completed_at),
  discount_value = case when discount_value = 0 and discount > 0 then discount else discount_value end,
  one_way_distance = case
    when one_way_distance = 0 and estimated_km > 0 then
      case when trip_type = 'round_trip' then round((estimated_km / 2.0)::numeric, 1) else estimated_km end
    else one_way_distance
  end
where booking_number is null
   or (status = 'completed' and journey_status <> 'completed')
   or (status = 'cancelled' and booking_status <> 'cancelled');

with numbered as (
  select
    id,
    owner_id,
    extract(year from coalesce(booking_date, (created_at at time zone 'Asia/Kolkata')::date))::int as yr,
    row_number() over (partition by owner_id order by created_at asc, id asc) as rn
  from public.bookings
  where booking_number is null
)
update public.bookings b
set booking_number = 'BK-' || n.yr::text || '-' || lpad(n.rn::text, greatest(4,length(n.rn::text)), '0')
from numbered n
where b.id = n.id
  and b.booking_number is null;

alter table public.bookings alter column booking_date set default ((now() at time zone 'Asia/Kolkata')::date);
update public.bookings set booking_date=(created_at at time zone 'Asia/Kolkata')::date where booking_date is null;
alter table public.bookings alter column booking_date set not null;

-- 4. Booking Vehicles (multi-vehicle support with vehicle snapshot & double-booking protection)
create table if not exists public.booking_vehicles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  booking_id uuid not null,
  vehicle_id uuid not null,
  vehicle_snapshot jsonb not null default '{}'::jsonb,
  assigned_start_at timestamptz not null,
  assigned_end_at timestamptz not null,
  pricing_snapshot jsonb,
  status text not null default 'confirmed'
    check (status in ('draft','confirmed','cancelled')),
  created_at timestamptz not null default now(),
  check (assigned_end_at > assigned_start_at),
  unique (booking_id, vehicle_id),
  foreign key (booking_id, owner_id) references public.bookings(id, owner_id) on delete cascade,
  foreign key (vehicle_id, owner_id) references public.vehicles(id, owner_id),
  constraint no_double_booking_vehicle exclude using gist (
    vehicle_id with =,
    tstzrange(assigned_start_at, assigned_end_at) with &&
  ) where (status = 'confirmed')
);

create index if not exists booking_vehicles_booking_idx on public.booking_vehicles (booking_id);
create index if not exists booking_vehicles_owner_range_idx on public.booking_vehicles (owner_id, assigned_start_at, assigned_end_at);

alter table public.booking_vehicles enable row level security;
drop policy if exists own_booking_vehicles on public.booking_vehicles;
create policy own_booking_vehicles on public.booking_vehicles
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
grant select, insert, update, delete on public.booking_vehicles to authenticated;

insert into public.booking_vehicles (
  owner_id,
  booking_id,
  vehicle_id,
  vehicle_snapshot,
  assigned_start_at,
  assigned_end_at,
  pricing_snapshot,
  status
)
select
  b.owner_id,
  b.id,
  b.vehicle_id,
  jsonb_build_object(
    'name', coalesce(v.name, 'Vehicle'),
    'reg_number', coalesce(v.reg_number, ''),
    'color', coalesce(v.color, '#2563eb'),
    'fuel_type', coalesce(v.fuel_type, 'diesel'),
    'seats', coalesce(v.seats, 7)
  ),
  b.start_at,
  b.end_at,
  jsonb_build_object(
    'fare_type', b.fare_type,
    'rate', b.rate,
    'base_price', b.base_price,
    'free_km', b.free_km,
    'fixed_price', b.fixed_price
  ),
  case
    when b.status = 'cancelled' then 'cancelled'
    when b.status = 'enquiry' then 'draft'
    else 'confirmed'
  end
from public.bookings b
left join public.vehicles v on v.id = b.vehicle_id and v.owner_id = b.owner_id
on conflict (booking_id, vehicle_id) do nothing;

-- 5. Payments: dedicated ledger categories, fare vs booking fee allocation, receipt # & idempotency
alter table public.payments
  add column if not exists receipt_number text,
  add column if not exists customer_id uuid,
  add column if not exists invoice_id uuid,
  add column if not exists category text not null default 'partial_payment'
    check (category in (
      'adjustable_advance',
      'booking_fee',
      'pre_journey',
      'during_journey',
      'completion',
      'partial_payment',
      'balance_settlement',
      'refund',
      'reversal'
    )),
  add column if not exists allocation text not null default 'fare'
    check (allocation in ('fare','booking_fee')),
  add column if not exists paid_at timestamptz not null default now(),
  add column if not exists transaction_status text not null default 'completed'
    check (transaction_status in ('completed','reversed','pending_sync','failed')),
  add column if not exists original_transaction_id uuid references public.payments(id) on delete set null,
  add column if not exists idempotency_key text,
  add column if not exists recorded_by text,
  add column if not exists created_at timestamptz not null default now();

create unique index if not exists payments_owner_idempotency_idx
  on public.payments (owner_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists payments_booking_idx on public.payments (booking_id);
create index if not exists payments_customer_idx on public.payments (owner_id, customer_id);

update public.payments p
set
  customer_id = b.customer_id,
  allocation = case when p.adjusts_bill = false then 'booking_fee' else 'fare' end,
  category = case
    when p.amount < 0 then 'refund'
    when p.adjusts_bill = false then 'booking_fee'
    when p.is_advance = true then 'adjustable_advance'
    else 'partial_payment'
  end,
  paid_at = coalesce(p.paid_at, (p.paid_on::text || ' 12:00:00+05:30')::timestamptz)
from public.bookings b
where b.id = p.booking_id
  and (p.customer_id is null or (p.adjusts_bill = false and p.category = 'partial_payment'));

-- 6. Expenses: expanded fuel/journey categories, booking linkage & recoverable customer flag
do $$
declare c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.expenses'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%type%'
  loop
    execute format('alter table public.expenses drop constraint if exists %I', c.conname);
  end loop;
end $$;

alter table public.expenses
  alter column amount type numeric(12,2),
  add constraint expenses_type_check
    check (type in ('petrol','diesel','cng','ev_charging','toll_tax','driver_allowance','service','driver','insurance','other')),
  add column if not exists booking_id uuid,
  add column if not exists payment_method text not null default 'cash'
    check (payment_method in ('cash','upi','bank','card','cheque','other')),
  add column if not exists recoverable_from_customer boolean not null default false,
  add column if not exists recovered_charge_applied boolean not null default false,
  add column if not exists receipt_path text,
  add column if not exists created_at timestamptz not null default now();

create index if not exists expenses_booking_idx on public.expenses (booking_id);

-- 7. Receipt sequences (RCP/YYYY-YY/0001) & Booking number sequence allocator
create table if not exists public.receipt_sequences (
  owner_id uuid not null references auth.users(id) on delete cascade,
  fy text not null,
  last_seq integer not null default 0 check (last_seq >= 0),
  primary key (owner_id, fy)
);

alter table public.receipt_sequences enable row level security;
drop policy if exists own_receipt_sequences on public.receipt_sequences;
create policy own_receipt_sequences on public.receipt_sequences
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
grant select, insert, update, delete on public.receipt_sequences to authenticated;

create or replace function public.allocate_booking_number(
  p_date date default ((now() at time zone 'Asia/Kolkata')::date)
) returns text
language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_seq integer;
  v_prefix text;
  v_yr integer := extract(year from coalesce(p_date, (now() at time zone 'Asia/Kolkata')::date))::int;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  update public.profiles
  set next_booking_seq = next_booking_seq + 1
  where id = v_uid
  returning next_booking_seq - 1, coalesce(nullif(trim(booking_prefix), ''), 'BK')
  into v_seq, v_prefix;

  if not found then
    raise exception 'profile missing';
  end if;

  return v_prefix || '-' || v_yr::text || '-' ||
    case when v_seq >= 10000 then v_seq::text else lpad(v_seq::text, 4, '0') end;
end;
$$;

create or replace function public.allocate_receipt_number(
  p_date date default ((now() at time zone 'Asia/Kolkata')::date)
) returns text
language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_fy text;
  v_seq integer;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  v_fy := public.indian_financial_year(coalesce(p_date, (now() at time zone 'Asia/Kolkata')::date));

  insert into public.receipt_sequences (owner_id, fy, last_seq)
  values (v_uid, v_fy, 1)
  on conflict on constraint receipt_sequences_pkey do update
    set last_seq = public.receipt_sequences.last_seq + 1
  returning public.receipt_sequences.last_seq into v_seq;

  return 'RCP/' || v_fy || '/' ||
    case when v_seq >= 10000 then v_seq::text else lpad(v_seq::text, 4, '0') end;
end;
$$;

-- 8. Bills enhancements ('adjusted' status, invoice_kind: final vs booking_fee), Invoice Adjustments & Audit Logs
do $$
declare c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.bills'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.bills drop constraint if exists %I', c.conname);
  end loop;
end $$;

alter table public.bills
  add constraint bills_status_check
    check (status in ('draft','finalized','adjusted','replaced','cancelled')),
  add column if not exists invoice_kind text not null default 'final'
    check (invoice_kind in ('final','booking_fee'));

drop index if exists public.bills_one_active_per_booking_idx;
create unique index if not exists bills_one_active_per_booking_kind_idx
  on public.bills (booking_id, invoice_kind)
  where (status in ('draft','finalized','adjusted'));

create table if not exists public.invoice_adjustments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  invoice_id uuid references public.bills(id) on delete cascade,
  booking_id uuid not null,
  adjustment_type text not null
    check (adjustment_type in ('credit_note','debit_note','fare_revision','cancellation_retention')),
  amount numeric(12,2) not null,
  reason text not null,
  created_by text,
  created_at timestamptz not null default now(),
  foreign key (booking_id, owner_id) references public.bookings(id, owner_id) on delete cascade
);

create index if not exists invoice_adjustments_booking_idx on public.invoice_adjustments (booking_id, created_at desc);

alter table public.invoice_adjustments enable row level security;
drop policy if exists own_invoice_adjustments on public.invoice_adjustments;
create policy own_invoice_adjustments on public.invoice_adjustments
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
grant select, insert, update, delete on public.invoice_adjustments to authenticated;

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entity_type text not null,
  entity_id uuid not null,
  action text not null,
  previous_value jsonb,
  new_value jsonb,
  reason text,
  performed_by text,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_entity_idx on public.audit_logs (owner_id, entity_type, entity_id, created_at desc);

alter table public.audit_logs enable row level security;
drop policy if exists own_audit_logs on public.audit_logs;
create policy own_audit_logs on public.audit_logs
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
grant select, insert on public.audit_logs to authenticated;

-- 9. Update bill allocator & get_or_create_bill_for_booking to support ATT-YYYY-0001 / SB/FY/XXXX and invoice_kind
create or replace function public._allocate_fy_bill_number(
  p_date date default ((now() at time zone 'Asia/Kolkata')::date)
) returns table(out_fy text, out_seq_no integer, out_bill_number text)
language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_fy text;
  v_seq integer;
  v_prefix text := 'ATT';
  v_yr integer := extract(year from coalesce(p_date, (now() at time zone 'Asia/Kolkata')::date))::int;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select coalesce(nullif(trim(invoice_prefix), ''), 'ATT')
  into v_prefix
  from public.profiles
  where id = v_uid;

  v_fy := public.indian_financial_year(coalesce(p_date, (now() at time zone 'Asia/Kolkata')::date));
  insert into public.bill_sequences (owner_id, fy, last_seq)
  values (v_uid, v_fy, 1)
  on conflict on constraint bill_sequences_pkey do update
    set last_seq = public.bill_sequences.last_seq + 1
  returning public.bill_sequences.last_seq into v_seq;

  out_fy := v_fy;
  out_seq_no := v_seq;
  if upper(v_prefix) = 'SB' then
    out_bill_number := 'SB/' || v_fy || '/' ||
      case when v_seq >= 10000 then v_seq::text else lpad(v_seq::text, 4, '0') end;
  else
    out_bill_number := upper(v_prefix) || '-' || v_yr::text || '-' ||
      case when v_seq >= 10000 then v_seq::text else lpad(v_seq::text, 4, '0') end;
  end if;
  return next;
end;
$$;

drop function if exists public.get_or_create_bill_for_booking(uuid, jsonb, numeric, date, text);
create or replace function public.get_or_create_bill_for_booking(
  p_booking uuid,
  p_snapshot jsonb,
  p_total numeric,
  p_bill_date date default ((now() at time zone 'Asia/Kolkata')::date),
  p_actor text default null,
  p_invoice_kind text default 'final'
) returns public.bills
language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.bookings;
  v_bill public.bills;
  v_alloc record;
  v_kind text := case when p_invoice_kind = 'booking_fee' then 'booking_fee' else 'final' end;
  v_clean_total numeric(12,2) := greatest(0, round(coalesce(p_total, 0), 2));
  v_date date := coalesce(p_bill_date, (now() at time zone 'Asia/Kolkata')::date);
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

  select * into v_bill
  from public.bills
  where booking_id = p_booking
    and owner_id = v_uid
    and invoice_kind = v_kind
    and status in ('draft','finalized','adjusted')
  order by created_at desc
  limit 1
  for update;

  if found then
    if v_bill.status = 'draft' then
      update public.bills
      set snapshot = coalesce(p_snapshot, snapshot),
          total_amount = v_clean_total,
          updated_at = now()
      where id = v_bill.id
      returning * into v_bill;
    end if;
    return v_bill;
  end if;

  select * into v_alloc from public._allocate_fy_bill_number(v_date);

  insert into public.bills (
    owner_id,
    booking_id,
    bill_number,
    financial_year,
    seq_no,
    status,
    invoice_kind,
    bill_date,
    snapshot,
    total_amount,
    audit_log
  ) values (
    v_uid,
    p_booking,
    v_alloc.out_bill_number,
    v_alloc.out_fy,
    v_alloc.out_seq_no,
    'draft',
    v_kind,
    v_date,
    coalesce(p_snapshot, '{}'::jsonb),
    v_clean_total,
    jsonb_build_array(
      jsonb_build_object(
        'action', 'created',
        'by', coalesce(nullif(trim(coalesce(p_actor, '')), ''), v_uid::text),
        'at', now()
      )
    )
  )
  returning * into v_bill;

  return v_bill;
end;
$$;

-- 10. Idempotent Payment Transaction RPC (supports allocations, categories, reversals, refunds & receipts)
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
    select * into v_existing
    from public.payments
    where owner_id = v_uid and idempotency_key = v_idemp
    limit 1;
    if found then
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
    set refund_amount = refund_amount + abs(v_amt),
        refund_method = v_mode,
        refund_reference = v_payment.reference,
        refund_status = 'refunded',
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

-- 12. Invoice Adjustment RPC (Credit/Debit note or audited post-finalization fare adjustment)
create or replace function public.adjust_finalized_invoice(
  p_invoice_id uuid,
  p_adjustment_type text,
  p_amount numeric,
  p_reason text,
  p_snapshot jsonb,
  p_new_total numeric,
  p_actor text default null
) returns public.bills
language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_bill public.bills;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_actor text := coalesce(nullif(trim(coalesce(p_actor, '')), ''), auth.uid()::text);
  v_clean_total numeric(12,2) := greatest(0, round(coalesce(p_new_total, 0), 2));
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if v_reason is null then
    raise exception 'adjustment reason is required';
  end if;

  select * into v_bill
  from public.bills
  where id = p_invoice_id and owner_id = v_uid
  for update;

  if not found then
    raise exception 'invoice not found';
  end if;

  insert into public.invoice_adjustments (
    owner_id, invoice_id, booking_id, adjustment_type, amount, reason, created_by
  ) values (
    v_uid, p_invoice_id, v_bill.booking_id, p_adjustment_type, round(coalesce(p_amount, 0), 2), v_reason, v_actor
  );

  update public.bills
  set status = case when status = 'finalized' then 'adjusted' else status end,
      snapshot = coalesce(p_snapshot, snapshot),
      total_amount = v_clean_total,
      updated_at = now(),
      audit_log = audit_log || jsonb_build_array(
        jsonb_build_object(
          'action', 'adjusted',
          'adjustment_type', p_adjustment_type,
          'amount', round(coalesce(p_amount, 0), 2),
          'reason', v_reason,
          'by', v_actor,
          'at', now()
        )
      )
  where id = p_invoice_id
  returning * into v_bill;

  insert into public.audit_logs (
    owner_id, entity_type, entity_id, action, new_value, reason, performed_by
  ) values (
    v_uid,
    'invoice',
    p_invoice_id,
    p_adjustment_type,
    jsonb_build_object('amount', p_amount, 'new_total', v_clean_total),
    v_reason,
    v_actor
  );

  return v_bill;
end;
$$;

-- 13. Refresh complete_booking_settlement so v3 columns, journey completion & payments stay atomic
create or replace function public.complete_booking_settlement(
  p_booking uuid,
  p_payload jsonb
) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.bookings;
  v_adj jsonb;
  v_pay jsonb;
  v_bill public.bills;
  v_actor text := coalesce(nullif(trim(coalesce(p_payload->>'actor', '')), ''), auth.uid()::text);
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
  if v_booking.status = 'cancelled' then
    raise exception 'cannot complete a cancelled booking';
  end if;

  update public.bookings
  set status = 'completed',
      booking_status = 'confirmed',
      journey_status = 'completed',
      completed_at = coalesce(completed_at, now()),
      actual_return_at = coalesce(
        nullif(trim(coalesce(p_payload->>'actual_return_at', '')), '')::timestamptz,
        actual_return_at,
        now()
      ),
      fare_type = coalesce(nullif(trim(coalesce(p_payload->>'fare_type', '')), ''), fare_type),
      rate = coalesce(nullif(trim(coalesce(p_payload->>'rate', '')), '')::numeric(12,2), rate),
      base_price = coalesce(nullif(trim(coalesce(p_payload->>'base_price', '')), '')::numeric(12,2), base_price),
      free_km = coalesce(nullif(trim(coalesce(p_payload->>'free_km', '')), '')::numeric(10,1), free_km),
      fixed_price = coalesce(nullif(trim(coalesce(p_payload->>'fixed_price', '')), '')::numeric(12,2), fixed_price),
      estimated_km = coalesce(nullif(trim(coalesce(p_payload->>'estimated_km', '')), '')::numeric(10,1), estimated_km),
      actual_distance = coalesce(nullif(trim(coalesce(p_payload->>'actual_distance', '')), '')::numeric(10,1), actual_distance),
      chargeable_distance = coalesce(nullif(trim(coalesce(p_payload->>'chargeable_distance', '')), '')::numeric(10,1), chargeable_distance),
      extra_km = coalesce(nullif(trim(coalesce(p_payload->>'extra_km', '')), '')::numeric(10,1), extra_km),
      extra_km_charges = coalesce(nullif(trim(coalesce(p_payload->>'extra_km_charges', '')), '')::numeric(12,2), extra_km_charges),
      waiting_charges = coalesce(nullif(trim(coalesce(p_payload->>'waiting_charges', '')), '')::numeric(12,2), waiting_charges),
      start_odo = case
        when p_payload ? 'start_odo' then nullif(trim(coalesce(p_payload->>'start_odo', '')), '')::numeric(10,1)
        else start_odo
      end,
      end_odo = case
        when p_payload ? 'end_odo' then nullif(trim(coalesce(p_payload->>'end_odo', '')), '')::numeric(10,1)
        else end_odo
      end,
      driver_charge = coalesce(nullif(trim(coalesce(p_payload->>'driver_charge', '')), '')::numeric(12,2), driver_charge),
      toll = coalesce(nullif(trim(coalesce(p_payload->>'toll', '')), '')::numeric(12,2), toll),
      parking = coalesce(nullif(trim(coalesce(p_payload->>'parking', '')), '')::numeric(12,2), parking),
      night_halt = coalesce(nullif(trim(coalesce(p_payload->>'night_halt', '')), '')::numeric(12,2), night_halt),
      other_charge_name = case
        when p_payload ? 'other_charge_name' then nullif(trim(coalesce(p_payload->>'other_charge_name', '')), '')
        else other_charge_name
      end,
      other_charge = coalesce(nullif(trim(coalesce(p_payload->>'other_charge', '')), '')::numeric(12,2), other_charge),
      discount_type = coalesce(nullif(trim(coalesce(p_payload->>'discount_type', '')), ''), discount_type),
      discount_value = coalesce(nullif(trim(coalesce(p_payload->>'discount_value', '')), '')::numeric(12,2), discount_value),
      discount = coalesce(nullif(trim(coalesce(p_payload->>'discount', '')), '')::numeric(12,2), discount),
      final_approved_fare = coalesce(nullif(trim(coalesce(p_payload->>'final_approved_fare', '')), '')::numeric(12,2), final_approved_fare),
      gst_enabled = coalesce((p_payload->>'gst_enabled')::boolean, gst_enabled),
      gst_rate = coalesce(nullif(trim(coalesce(p_payload->>'gst_rate', '')), '')::numeric(5,2), gst_rate),
      gst_type = coalesce(nullif(trim(coalesce(p_payload->>'gst_type', '')), ''), gst_type),
      payment_due_date = case
        when p_payload ? 'payment_due_date' then nullif(trim(coalesce(p_payload->>'payment_due_date', '')), '')::date
        else payment_due_date
      end,
      journey_notes = case
        when p_payload ? 'journey_notes' then nullif(trim(coalesce(p_payload->>'journey_notes', '')), '')
        else journey_notes
      end,
      note = case
        when p_payload ? 'note' then nullif(trim(coalesce(p_payload->>'note', '')), '')
        else note
      end,
      updated_at = now()
  where id = p_booking and owner_id = v_uid
  returning * into v_booking;

  if jsonb_typeof(p_payload->'advance_adjustments') = 'array' then
    for v_adj in select * from jsonb_array_elements(p_payload->'advance_adjustments') loop
      update public.payments
      set adjusts_bill = coalesce((v_adj->>'adjusts_bill')::boolean, true),
          allocation = case when coalesce((v_adj->>'adjusts_bill')::boolean, true) then 'fare' else 'booking_fee' end
      where id = (v_adj->>'id')::uuid
        and booking_id = p_booking
        and owner_id = v_uid;
    end loop;
  end if;

  if jsonb_typeof(p_payload->'new_payments') = 'array' then
    for v_pay in select * from jsonb_array_elements(p_payload->'new_payments') loop
      if coalesce((v_pay->>'amount')::numeric(12,2), 0) <> 0 then
        perform public.record_payment_transaction(
          p_booking,
          v_pay || jsonb_build_object('actor', v_actor)
        );
      end if;
    end loop;
  end if;

  insert into public.audit_logs (
    owner_id, entity_type, entity_id, action, new_value, reason, performed_by
  ) values (
    v_uid,
    'booking',
    p_booking,
    'journey_completed',
    jsonb_build_object(
      'final_approved_fare', v_booking.final_approved_fare,
      'actual_distance', v_booking.actual_distance,
      'chargeable_distance', v_booking.chargeable_distance
    ),
    nullif(trim(coalesce(p_payload->>'fare_change_reason', '')), ''),
    v_actor
  );

  if coalesce((p_payload->>'create_bill')::boolean, false) then
    select * into v_bill
    from public.get_or_create_bill_for_booking(
      p_booking,
      p_payload->'bill_snapshot',
      (p_payload->>'bill_total')::numeric,
      (now() at time zone 'Asia/Kolkata')::date,
      v_actor,
      'final'
    );
    return jsonb_build_object(
      'booking_id', v_booking.id,
      'bill_id', v_bill.id,
      'bill_number', v_bill.bill_number
    );
  end if;

  return jsonb_build_object(
    'booking_id', v_booking.id,
    'bill_id', null,
    'bill_number', null
  );
end;
$$;

grant execute on function public.allocate_booking_number(date) to authenticated;
grant execute on function public.allocate_receipt_number(date) to authenticated;
grant execute on function public.get_or_create_bill_for_booking(uuid, jsonb, numeric, date, text, text) to authenticated;
grant execute on function public.record_payment_transaction(uuid, jsonb) to authenticated;
grant execute on function public.cancel_booking_with_settlement(uuid, jsonb) to authenticated;
grant execute on function public.adjust_finalized_invoice(uuid, text, numeric, text, jsonb, numeric, text) to authenticated;
grant execute on function public.complete_booking_settlement(uuid, jsonb) to authenticated;

-- 14. Public bill RPC refresh (includes category/allocation/receipt_number and excludes reversed/failed transactions if reversed)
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
    and public_token = p_token;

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
        'reference', p.reference,
        'is_advance', p.is_advance,
        'transaction_status', p.transaction_status,
        'note', p.note
      )
      order by p.paid_on asc, p.id asc
    ),
    '[]'::jsonb
  ) into v_payments
  from public.payments p
  where p.booking_id = v_bill.booking_id;

  return jsonb_build_object(
    'bill', jsonb_build_object(
      'id', v_bill.id,
      'bill_number', v_bill.bill_number,
      'status', v_bill.status,
      'invoice_kind', v_bill.invoice_kind,
      'bill_date', v_bill.bill_date,
      'snapshot', v_bill.snapshot,
      'total_amount', v_bill.total_amount,
      'finalized_at', v_bill.finalized_at
    ),
    'booking_status', coalesce(v_booking_status, 'confirmed'),
    'payments', v_payments
  );
end;
$$;

