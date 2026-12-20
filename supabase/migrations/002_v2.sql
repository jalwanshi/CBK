-- SafarBook: Consolidated follow-up SQL (safe to run once or re-run after schema.sql).
-- Paste the entire file into Supabase Dashboard > SQL Editor and click Run.
-- Never removes existing data. Keeps strict owner_id = auth.uid() RLS (no service_role needed).

-- 1. Profiles: extended business, branding, bank, terms & GST fields
alter table public.profiles
  add column if not exists email text,
  add column if not exists alt_phone text,
  add column if not exists address text,
  add column if not exists bank_details text,
  add column if not exists bill_terms text,
  add column if not exists logo_path text,
  add column if not exists signature_path text,
  add column if not exists gst_enabled boolean not null default false,
  add column if not exists gstin text,
  add column if not exists gst_rate numeric(5,2) not null default 0 check (gst_rate between 0 and 100),
  add column if not exists sac_code text;

-- 2. Vehicles: fuel type & private photo path
alter table public.vehicles
  add column if not exists fuel_type text not null default 'diesel'
    check (fuel_type in ('petrol','diesel','cng','petrol_cng','electric')),
  add column if not exists photo_path text;

-- 3. Customers: optional GSTIN
alter table public.customers
  add column if not exists gstin text;

-- 4. Bookings: v2 GST/trip/cancel fields + lifecycle timestamps, other charge line & numeric(12,2) precision
alter table public.bookings
  alter column rate type numeric(12,2),
  alter column base_price type numeric(12,2),
  alter column fixed_price type numeric(12,2),
  alter column driver_charge type numeric(12,2),
  alter column toll type numeric(12,2),
  alter column parking type numeric(12,2),
  alter column night_halt type numeric(12,2),
  alter column discount type numeric(12,2),
  add column if not exists trip_type text not null default 'round_trip'
    check (trip_type in ('one_way','round_trip')),
  add column if not exists gst_enabled boolean not null default false,
  add column if not exists gst_rate numeric(5,2) not null default 0 check (gst_rate between 0 and 100),
  add column if not exists gst_type text not null default 'cgst_sgst'
    check (gst_type in ('cgst_sgst','igst')),
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancel_reason text,
  add column if not exists started_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists other_charge_name text,
  add column if not exists other_charge numeric(12,2) not null default 0 check (other_charge >= 0);

-- 5. Payments: numeric(12,2), adjusts_bill, expanded modes (cash/upi/bank/card/cheque/other), reference & advance flag
do $$
declare c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.payments'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%mode%'
  loop
    execute format('alter table public.payments drop constraint if exists %I', c.conname);
  end loop;
end $$;

alter table public.payments
  alter column amount type numeric(12,2),
  add constraint payments_mode_check
    check (mode in ('cash','upi','bank','card','cheque','other')),
  add column if not exists adjusts_bill boolean not null default true,
  add column if not exists reference text,
  add column if not exists is_advance boolean not null default false;

-- 6. Private media bucket (2 MB cap, PNG/JPG/WEBP, strict <user id>/... RLS)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = 2097152,
      allowed_mime_types = array['image/png','image/jpeg','image/webp'];

drop policy if exists media_own_files on storage.objects;
create policy media_own_files on storage.objects for all to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- 7. Per-owner, per-financial-year bill counter (no gaps, never reused)
create table if not exists public.bill_sequences (
  owner_id uuid not null references auth.users(id) on delete cascade,
  fy text not null,
  last_seq integer not null default 0 check (last_seq >= 0),
  primary key (owner_id, fy)
);

alter table public.bill_sequences enable row level security;
drop policy if exists own_bill_sequences on public.bill_sequences;
create policy own_bill_sequences on public.bill_sequences
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
grant select, insert, update, delete on public.bill_sequences to authenticated;

-- 8. Snapshot Bills table (Draft / Finalized / Replaced / Cancelled + print tracking + audit log)
create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  booking_id uuid not null,
  bill_number text not null,
  financial_year text not null,
  seq_no integer not null check (seq_no > 0),
  status text not null default 'draft'
    check (status in ('draft','finalized','replaced','cancelled')),
  bill_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  snapshot jsonb not null,
  total_amount numeric(12,2) not null default 0 check (total_amount >= 0),
  finalized_at timestamptz,
  first_printed_at timestamptz,
  last_printed_at timestamptz,
  print_count integer not null default 0 check (print_count >= 0),
  replaces_bill_id uuid references public.bills(id) on delete set null,
  replaced_by_bill_id uuid references public.bills(id) on delete set null,
  revision_reason text,
  audit_log jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, bill_number),
  unique (owner_id, financial_year, seq_no),
  foreign key (booking_id, owner_id) references public.bookings(id, owner_id) on delete cascade
);

create index if not exists bills_owner_created_idx on public.bills (owner_id, created_at desc);
create index if not exists bills_booking_idx on public.bills (booking_id);
create unique index if not exists bills_one_active_per_booking_idx
  on public.bills (booking_id)
  where (status in ('draft','finalized'));

alter table public.bills enable row level security;
drop policy if exists own_bills on public.bills;
create policy own_bills on public.bills
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
grant select, insert, update, delete on public.bills to authenticated;

-- 9. Indian financial year helper (April 1 to March 31, e.g. '2026-27')
create or replace function public.indian_financial_year(
  p_date date default ((now() at time zone 'Asia/Kolkata')::date)
) returns text
language sql immutable as $$
  select case
    when extract(month from p_date) >= 4 then
      extract(year from p_date)::int::text || '-' || right((extract(year from p_date)::int + 1)::text, 2)
    else
      (extract(year from p_date)::int - 1)::text || '-' || right(extract(year from p_date)::int::text, 2)
  end;
$$;

-- 10. Internal sequential bill number allocator (respects owner_id = auth.uid())
drop function if exists public._allocate_fy_bill_number(date);
create or replace function public._allocate_fy_bill_number(
  p_date date default ((now() at time zone 'Asia/Kolkata')::date)
) returns table(out_fy text, out_seq_no integer, out_bill_number text)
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
  insert into public.bill_sequences (owner_id, fy, last_seq)
  values (v_uid, v_fy, 1)
  on conflict on constraint bill_sequences_pkey do update
    set last_seq = public.bill_sequences.last_seq + 1
  returning public.bill_sequences.last_seq into v_seq;

  out_fy := v_fy;
  out_seq_no := v_seq;
  out_bill_number := 'SB/' || v_fy || '/' ||
    case when v_seq >= 10000 then v_seq::text else lpad(v_seq::text, 4, '0') end;
  return next;
end;
$$;

-- 11. Get existing active bill or create Draft bill with atomic FY number + snapshot
create or replace function public.get_or_create_bill_for_booking(
  p_booking uuid,
  p_snapshot jsonb,
  p_total numeric,
  p_bill_date date default ((now() at time zone 'Asia/Kolkata')::date),
  p_actor text default null
) returns public.bills
language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.bookings;
  v_bill public.bills;
  v_alloc record;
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
    and status in ('draft','finalized')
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

-- 12. Mark bill Finalized on first Print/PDF download, or increment Reprint count with frozen snapshot
create or replace function public.finalize_and_print_bill(
  p_bill uuid,
  p_snapshot jsonb default null,
  p_actor text default null
) returns public.bills
language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_bill public.bills;
  v_actor text := coalesce(nullif(trim(p_actor), ''), auth.uid()::text);
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select * into v_bill
  from public.bills
  where id = p_bill and owner_id = v_uid
  for update;

  if not found then
    raise exception 'bill not found';
  end if;

  if v_bill.status in ('replaced','cancelled') then
    raise exception 'cannot finalize a replaced or cancelled bill';
  end if;

  if v_bill.status = 'draft' then
    update public.bills
    set status = 'finalized',
        snapshot = coalesce(p_snapshot, snapshot),
        finalized_at = coalesce(finalized_at, now()),
        first_printed_at = coalesce(first_printed_at, now()),
        last_printed_at = now(),
        print_count = print_count + 1,
        updated_at = now(),
        audit_log = audit_log || jsonb_build_array(
          jsonb_build_object(
            'action', 'finalized',
            'by', v_actor,
            'at', now(),
            'print_count', v_bill.print_count + 1
          )
        )
    where id = p_bill
    returning * into v_bill;
  else
    -- Finalized bill: snapshot NEVER changes on reprint
    update public.bills
    set last_printed_at = now(),
        print_count = print_count + 1,
        updated_at = now(),
        audit_log = audit_log || jsonb_build_array(
          jsonb_build_object(
            'action', 'reprinted',
            'by', v_actor,
            'at', now(),
            'print_count', v_bill.print_count + 1
          )
        )
    where id = p_bill
    returning * into v_bill;
  end if;

  return v_bill;
end;
$$;

-- 13. Create revised bill with mandatory reason; marks old bill Replaced
create or replace function public.revise_bill(
  p_old_bill uuid,
  p_reason text,
  p_snapshot jsonb,
  p_total numeric,
  p_actor text default null
) returns public.bills
language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_old public.bills;
  v_new public.bills;
  v_alloc record;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_actor text := coalesce(nullif(trim(p_actor), ''), auth.uid()::text);
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_clean_total numeric(12,2) := greatest(0, round(coalesce(p_total, 0), 2));
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if v_reason is null then
    raise exception 'revision reason is required';
  end if;

  select * into v_old
  from public.bills
  where id = p_old_bill and owner_id = v_uid
  for update;

  if not found then
    raise exception 'bill not found';
  end if;
  if v_old.status <> 'finalized' then
    raise exception 'only finalized bills can be revised';
  end if;

  select * into v_alloc from public._allocate_fy_bill_number(v_today);

  update public.bills
  set status = 'replaced',
      updated_at = now(),
      audit_log = audit_log || jsonb_build_array(
        jsonb_build_object(
          'action', 'replaced',
          'reason', v_reason,
          'new_bill_number', v_alloc.out_bill_number,
          'by', v_actor,
          'at', now()
        )
      )
  where id = v_old.id;

  insert into public.bills (
    owner_id,
    booking_id,
    bill_number,
    financial_year,
    seq_no,
    status,
    bill_date,
    snapshot,
    total_amount,
    replaces_bill_id,
    revision_reason,
    audit_log
  ) values (
    v_uid,
    v_old.booking_id,
    v_alloc.out_bill_number,
    v_alloc.out_fy,
    v_alloc.out_seq_no,
    'draft',
    v_today,
    coalesce(p_snapshot, v_old.snapshot),
    v_clean_total,
    v_old.id,
    v_reason,
    jsonb_build_array(
      jsonb_build_object(
        'action', 'revised_from',
        'old_bill_number', v_old.bill_number,
        'reason', v_reason,
        'by', v_actor,
        'at', now()
      )
    )
  )
  returning * into v_new;

  update public.bills
  set replaced_by_bill_id = v_new.id
  where id = v_old.id;

  return v_new;
end;
$$;

-- 14. Add payment safely (also logs audit entry if an active bill exists)
create or replace function public.add_payment_to_booking_bill(
  p_booking uuid,
  p_amount numeric,
  p_mode text,
  p_paid_on date,
  p_reference text default null,
  p_note text default null,
  p_adjusts_bill boolean default true,
  p_actor text default null
) returns public.payments
language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_payment public.payments;
  v_actor text := coalesce(nullif(trim(p_actor), ''), auth.uid()::text);
  v_clean_amt numeric(12,2) := round(coalesce(p_amount, 0), 2);
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if v_clean_amt = 0 then
    raise exception 'payment amount cannot be zero';
  end if;

  insert into public.payments (
    owner_id,
    booking_id,
    amount,
    mode,
    paid_on,
    reference,
    note,
    adjusts_bill,
    is_advance
  ) values (
    v_uid,
    p_booking,
    v_clean_amt,
    coalesce(nullif(trim(p_mode), ''), 'cash'),
    coalesce(p_paid_on, (now() at time zone 'Asia/Kolkata')::date),
    nullif(trim(coalesce(p_reference, '')), ''),
    nullif(trim(coalesce(p_note, '')), ''),
    coalesce(p_adjusts_bill, true),
    false
  )
  returning * into v_payment;

  update public.bills
  set updated_at = now(),
      audit_log = audit_log || jsonb_build_array(
        jsonb_build_object(
          'action', 'payment_added',
          'amount', v_clean_amt,
          'mode', v_payment.mode,
          'reference', v_payment.reference,
          'paid_on', v_payment.paid_on,
          'by', v_actor,
          'at', now()
        )
      )
  where booking_id = p_booking
    and owner_id = v_uid
    and status in ('draft','finalized');

  return v_payment;
end;
$$;

-- 15. Atomic settlement completion transaction: updates booking + advances + new payments + optional bill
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
      completed_at = coalesce(completed_at, now()),
      fare_type = coalesce(nullif(trim(coalesce(p_payload->>'fare_type', '')), ''), fare_type),
      rate = coalesce(nullif(trim(coalesce(p_payload->>'rate', '')), '')::numeric(12,2), rate),
      base_price = coalesce(nullif(trim(coalesce(p_payload->>'base_price', '')), '')::numeric(12,2), base_price),
      free_km = coalesce(nullif(trim(coalesce(p_payload->>'free_km', '')), '')::numeric(10,1), free_km),
      fixed_price = coalesce(nullif(trim(coalesce(p_payload->>'fixed_price', '')), '')::numeric(12,2), fixed_price),
      estimated_km = coalesce(nullif(trim(coalesce(p_payload->>'estimated_km', '')), '')::numeric(10,1), estimated_km),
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
      discount = coalesce(nullif(trim(coalesce(p_payload->>'discount', '')), '')::numeric(12,2), discount),
      gst_enabled = coalesce((p_payload->>'gst_enabled')::boolean, gst_enabled),
      gst_rate = coalesce(nullif(trim(coalesce(p_payload->>'gst_rate', '')), '')::numeric(5,2), gst_rate),
      gst_type = coalesce(nullif(trim(coalesce(p_payload->>'gst_type', '')), ''), gst_type),
      note = case
        when p_payload ? 'note' then nullif(trim(coalesce(p_payload->>'note', '')), '')
        else note
      end
  where id = p_booking and owner_id = v_uid
  returning * into v_booking;

  if jsonb_typeof(p_payload->'advance_adjustments') = 'array' then
    for v_adj in select * from jsonb_array_elements(p_payload->'advance_adjustments') loop
      update public.payments
      set adjusts_bill = coalesce((v_adj->>'adjusts_bill')::boolean, true)
      where id = (v_adj->>'id')::uuid
        and booking_id = p_booking
        and owner_id = v_uid;
    end loop;
  end if;

  if jsonb_typeof(p_payload->'new_payments') = 'array' then
    for v_pay in select * from jsonb_array_elements(p_payload->'new_payments') loop
      if coalesce((v_pay->>'amount')::numeric(12,2), 0) <> 0 then
        insert into public.payments (
          owner_id,
          booking_id,
          amount,
          mode,
          paid_on,
          reference,
          note,
          adjusts_bill,
          is_advance
        ) values (
          v_uid,
          p_booking,
          round((v_pay->>'amount')::numeric, 2),
          coalesce(nullif(trim(v_pay->>'mode'), ''), 'cash'),
          coalesce(nullif(v_pay->>'paid_on', '')::date, (now() at time zone 'Asia/Kolkata')::date),
          nullif(trim(coalesce(v_pay->>'reference', '')), ''),
          nullif(trim(coalesce(v_pay->>'note', '')), ''),
          coalesce((v_pay->>'adjusts_bill')::boolean, true),
          false
        );
      end if;
    end loop;
  end if;

  if coalesce((p_payload->>'create_bill')::boolean, false) then
    select * into v_bill
    from public.get_or_create_bill_for_booking(
      p_booking,
      p_payload->'bill_snapshot',
      (p_payload->>'bill_total')::numeric,
      (now() at time zone 'Asia/Kolkata')::date,
      v_actor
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

grant execute on function public.indian_financial_year(date) to authenticated;
grant execute on function public._allocate_fy_bill_number(date) to authenticated;
grant execute on function public.get_or_create_bill_for_booking(uuid, jsonb, numeric, date, text) to authenticated;
grant execute on function public.finalize_and_print_bill(uuid, jsonb, text) to authenticated;
grant execute on function public.revise_bill(uuid, text, jsonb, numeric, text) to authenticated;
grant execute on function public.add_payment_to_booking_bill(uuid, numeric, text, date, text, text, boolean, text) to authenticated;
grant execute on function public.complete_booking_settlement(uuid, jsonb) to authenticated;

-- 16. Public unguessable token on bills so customers can view & download a shared WhatsApp bill link without login
alter table public.bills
  add column if not exists public_token uuid not null default gen_random_uuid();

create unique index if not exists bills_public_token_idx
  on public.bills (public_token);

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
        'amount', p.amount,
        'mode', p.mode,
        'paid_on', p.paid_on,
        'adjusts_bill', p.adjusts_bill,
        'reference', p.reference,
        'is_advance', p.is_advance,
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

grant execute on function public.get_public_bill(uuid, uuid) to anon, authenticated;
