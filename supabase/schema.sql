-- Car Booking app database. Supabase > SQL Editor me poora paste karke ek baar Run karein.
create extension if not exists btree_gist;

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  business_name text,
  garage_location text,
  upi_id text,
  next_bill_no integer not null default 1,
  created_at timestamptz not null default now()
);

create table vehicles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  reg_number text not null,
  seats integer not null default 7 check (seats > 0),
  color text not null default '#2563eb',
  per_km_rate numeric(10,2) not null default 0 check (per_km_rate >= 0),
  base_price numeric(10,2) not null default 0 check (base_price >= 0),
  insurance_expiry date,
  puc_expiry date,
  permit_expiry date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  unique (owner_id, reg_number)
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  phone text,
  address text,
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table routes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  from_place text not null,
  to_place text not null,
  one_way_price numeric(10,2) check (one_way_price >= 0),
  round_trip_price numeric(10,2) check (round_trip_price >= 0),
  created_at timestamptz not null default now()
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  vehicle_id uuid not null,
  customer_id uuid not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  pickup text not null,
  drop_place text,
  status text not null default 'confirmed'
    check (status in ('enquiry','confirmed','ongoing','completed','cancelled')),
  fare_type text not null check (fare_type in ('per_km','base_km','fixed')),
  rate numeric(10,2) not null default 0 check (rate >= 0),
  min_km numeric(10,1) not null default 0 check (min_km >= 0),
  base_price numeric(10,2) not null default 0 check (base_price >= 0),
  free_km numeric(10,1) not null default 0 check (free_km >= 0),
  fixed_price numeric(10,2) not null default 0 check (fixed_price >= 0),
  estimated_km numeric(10,1) not null default 0 check (estimated_km >= 0),
  start_odo numeric(10,1) check (start_odo >= 0),
  end_odo numeric(10,1),
  driver_charge numeric(10,2) not null default 0 check (driver_charge >= 0),
  toll numeric(10,2) not null default 0 check (toll >= 0),
  parking numeric(10,2) not null default 0 check (parking >= 0),
  night_halt numeric(10,2) not null default 0 check (night_halt >= 0),
  discount numeric(10,2) not null default 0 check (discount >= 0),
  diesel_included boolean not null default true,
  note text,
  bill_no integer,
  created_at timestamptz not null default now(),
  check (end_at > start_at),
  check (end_odo is null or start_odo is null or end_odo >= start_odo),
  unique (id, owner_id),
  unique (owner_id, bill_no),
  -- booking sirf apni hi gadi aur apne hi customer se jud sakti hai
  foreign key (vehicle_id, owner_id) references vehicles (id, owner_id),
  foreign key (customer_id, owner_id) references customers (id, owner_id),
  -- ek gadi ki do pakki bookings ka samay takra nahi sakta
  constraint no_double_booking exclude using gist (
    vehicle_id with =,
    tstzrange(start_at, end_at) with &&
  ) where (status <> 'cancelled' and status <> 'enquiry')
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  booking_id uuid not null,
  amount numeric(10,2) not null check (amount <> 0),
  mode text not null default 'cash' check (mode in ('cash','upi','bank')),
  paid_on date not null default ((now() at time zone 'Asia/Kolkata')::date),
  note text,
  foreign key (booking_id, owner_id) references bookings (id, owner_id) on delete cascade
);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  vehicle_id uuid not null,
  type text not null check (type in ('diesel','service','driver','insurance','other')),
  amount numeric(10,2) not null check (amount > 0),
  spent_on date not null default ((now() at time zone 'Asia/Kolkata')::date),
  note text,
  foreign key (vehicle_id, owner_id) references vehicles (id, owner_id)
);

create index bookings_owner_start on bookings (owner_id, start_at);

-- Bill number dene wala function: pehli baar milta hai, phir wahi rehta hai
create function assign_bill_no(p_booking uuid) returns integer
language plpgsql security invoker set search_path = public as $$
declare v_no integer;
begin
  select bill_no into v_no from bookings where id = p_booking and owner_id = auth.uid() for update;
  if not found then raise exception 'booking not found'; end if;
  if v_no is null then
    update profiles set next_bill_no = next_bill_no + 1 where id = auth.uid()
      returning next_bill_no - 1 into v_no;
    if v_no is null then raise exception 'profile missing'; end if;
    update bookings set bill_no = v_no where id = p_booking;
  end if;
  return v_no;
end $$;

-- Security: har user ko sirf apna data
alter table profiles enable row level security;
create policy own_profile on profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['vehicles','customers','routes','bookings','payments','expenses'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_rows on %I for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
  end loop;
end $$;

grant select, insert, update, delete on profiles, vehicles, customers, routes, bookings, payments, expenses to authenticated;
grant execute on function assign_bill_no(uuid) to authenticated;
