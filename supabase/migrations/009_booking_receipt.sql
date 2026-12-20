begin;
create table if not exists public.receipt_links_v9(booking_id uuid primary key references public.bookings(id) on delete cascade, customer_id uuid, token uuid unique default gen_random_uuid(),expires timestamptz);
alter table public.receipt_links_v9 enable row level security;
revoke all on public.receipt_links_v9 from public,anon,authenticated;
create or replace function public.receipt_link_v9(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare c uuid;t uuid;
begin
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
where r.token=p_token and r.expires>now() and r.customer_id=b.customer_id and b.booking_status='confirmed' and b.archived_at is null
$$;
revoke all on function public.receipt_link_v9(uuid),public.read_receipt_v9(uuid) from public,anon,authenticated;
grant execute on function public.receipt_link_v9(uuid) to authenticated;
grant execute on function public.read_receipt_v9(uuid) to anon,authenticated;
commit;
