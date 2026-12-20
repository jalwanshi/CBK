-- Step 1. Run this statement by itself, even on an empty project.
select to_regclass('public.bookings') as base_table,
       to_regclass('public.bills') as v2_bills,
       to_regclass('public.booking_vehicles') as v3_cars,
       to_regprocedure('public.app_schema_version()') as v4_check;
-- Step 2. Read-only V3 / V4 audit. Compare every assignment using the parent schedule.
with assignments as (
 select id as booking_id,owner_id,vehicle_id from public.bookings
 union select booking_id,owner_id,vehicle_id from public.booking_vehicles
), slots as (
 select a.vehicle_id, b.id, b.booking_number, b.start_at,b.end_at
 from assignments a join public.bookings b on b.id=a.booking_id and b.owner_id=a.owner_id
 where b.status not in ('cancelled','enquiry')
)
select x.vehicle_id,x.booking_number as booking_a,y.booking_number as booking_b,x.start_at,y.start_at
from slots x join slots y on x.id<y.id and x.vehicle_id=y.vehicle_id
where tstzrange(x.start_at,x.end_at) && tstzrange(y.start_at,y.end_at);
-- Step 3. Review dates against historical receipts. A difference may be intentional.
select booking_number,booking_date,(created_at at time zone 'Asia/Kolkata')::date as created_ist
from public.bookings where booking_date<>(created_at at time zone 'Asia/Kolkata')::date;
