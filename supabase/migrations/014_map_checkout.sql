-- Run after 013_connect.sql. Existing tracking links remain usable.
begin;
alter table sb51.requests add column if not exists review_id uuid unique not null default gen_random_uuid();
create or replace function sb51.web14(op text,args jsonb,verified boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 s sb51.sites; r sb51.requests; p public.profiles; v public.vehicles; a timestamptz; b timestamptz;
 x jsonb; q jsonb; km numeric; total numeric; adv numeric; ref text:=trim(args->>'utr'); rt boolean;
begin
 if op in ('status','submit','release') then
 select * into strict r from sb51.requests where token=(args->>'token')::uuid and ends>now()-interval '30 days' for update;
 if op='status' and r.state='hold' and not exists(select from sb51.sites w join sb51.members m on w.uid=m.uid cross join sb51.config h where w.uid=r.uid and w.live and m.state='approved' and not h.maintenance and not ((m.disabled||h.disabled) && array['new_booking','receipts','payments','customers','booking_vehicles'])) then r.until_at:=now(); end if;
 if op='release' and r.state='hold' then
 update sb51.requests set until_at=now() where token=r.token returning * into r;
 elsif op='submit' and r.state in ('hold','clarify') then
 if coalesce(ref,'') !~ '^[0-9]{12}$' or ref ~ '^([0-9])\1+$' then raise exception 'Enter the 12 digit bank UTR';end if;
 if args->>'proof' is not null then raise exception 'Please submit the bank UTR without a screenshot'; end if;
 perform pg_advisory_xact_lock(hashtextextended(r.uid::text||ref,13));
 if exists(select from sb51.requests where uid=r.uid and utr=ref and state in ('confirmed','refunded')) or exists(select from public.payments where owner_id=r.uid and mode='upi' and reference=ref)
 then raise exception 'Reference already recorded. Contact the operator before paying again.';end if;
 update sb51.requests set state='review',utr=ref,proof=args->>'proof',submitted=now(),message=null,
 until_at=case when until_at>now() and state='hold' then now()+interval '30 minutes' else now() end
 where token=r.token returning * into r;
 end if;
 return jsonb_build_object('token',r.token,'quote',r.quote||jsonb_build_object('logo',(select logo from sb51.sites where uid=r.uid)),'state',case when r.state='confirmed' then coalesce((select booking_status from public.bookings where id=r.booking),'cancelled') else r.state end,
 'until',r.until_at,'starts',r.starts,'ends',r.ends,'utr',r.utr,'message',r.message,'refund',r.refund_ref,'receipt',r.receipt,
 'invoice',(select jsonb_build_object('id',i.id,'token',i.public_token,'number',i.bill_number)
 from public.bills i join public.bookings bo on bo.id=i.booking_id join sb51.members m on m.uid=bo.owner_id cross join sb51.config cfg
 where bo.id=r.booking and bo.customer_id=r.customer and bo.status='completed' and bo.archived_at is null and i.invoice_kind='final'
 and m.state='approved' and not ((m.disabled||cfg.disabled) && array['receipts','bills'])
 and i.status in ('finalized','adjusted') and not i.link_revoked and i.link_expires_at>now() order by i.finalized_at desc limit 1),'pickup',r.pickup,'destination',r.destination,'server',now());
 end if;
 select * into s from sb51.sites where slug=(args->>'slug')::uuid and live;
 if s.uid is null or not exists(select from sb51.members m cross join sb51.config c where m.uid=s.uid and m.state='approved' and not c.maintenance
 and not ((m.disabled||c.disabled) && array['new_booking','receipts','payments','customers','booking_vehicles'])
 and (m.booking_limit=0 or m.booking_limit>(select count(*) from public.bookings where owner_id=m.uid)))
 then raise exception 'Online bookings are paused. Contact the operator.';end if;
 select * into strict p from public.profiles where id=s.uid;
 if coalesce(p.upi_id,'') !~ '^[a-zA-Z0-9._-]{2,128}@[a-zA-Z0-9.-]{2,64}$' or nullif(trim(p.business_name),'') is null or nullif(trim(p.phone),'') is null then raise exception 'Operator setup incomplete';end if;
 if op='site' then return jsonb_build_object('logo',s.logo,'brand',p.business_name,'phone',p.phone,'routes','[]'::jsonb,'terms',s.terms);end if;
 if op='calendar' then
 a:=date_trunc('month',(args->>'month')::date::timestamp) at time zone 'Asia/Kolkata';
 if a is null or not isfinite(a) or a<now()-interval '32 days' or a>now()+interval '2 years' or
 coalesce((args->>'days')::int,-1) not between 0 and 30 or
 coalesce(args->>'pickup','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(args->>'drop','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Check trip time';end if;
 return (select jsonb_agg(jsonb_build_object('day',to_char(day,'YYYY-MM-DD'),'count',
 case when st<now()+interval '45 minutes' or st>now()+interval '2 years' or en<=st or en>st+interval '30 days' then -1 else
 (select count(*) from public.vehicles where owner_id=s.uid and id=any(s.cars) and active and per_km_rate>0 and sb51.slot_free(id,st,en)) end) order by day)
 from generate_series(a at time zone 'Asia/Kolkata',(a at time zone 'Asia/Kolkata')+interval '1 month'-interval '1 day',interval '1 day') day
 cross join lateral (select (day::date+(args->>'pickup')::time) at time zone 'Asia/Kolkata' st, ((day::date+(args->>'days')::int)+(args->>'drop')::time) at time zone 'Asia/Kolkata' en) slot);
 end if;
 a:=(args->>'start')::timestamptz;b:=(args->>'end')::timestamptz;
 if a is null or b is null or not isfinite(a) or not isfinite(b) or a<now()+interval '45 minutes' or b<=a or b>a+interval '30 days' or a>now()+interval '2 years' then raise exception 'Choose a future trip at least 45 minutes ahead, up to 30 days long.';end if;
 if op='cars' then return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'seats',seats,'rate',per_km_rate,'base',base_price,'available',sb51.slot_free(id,a,b)) order by name)
 from public.vehicles where owner_id=s.uid and id=any(s.cars) and active and per_km_rate>0),'[]');end if;
 if op is distinct from 'hold' or verified is not true then raise exception 'Reload the booking website before payment';end if;
 if coalesce(args->>'type','') not in ('round_trip','one_way') then raise exception 'Select direction';end if;
 rt:=args->>'type'='round_trip';
 x:=jsonb_build_object('from','Pickup','to','Drop','km',round((args->>'meters')::numeric/1000,1));
 if (x->>'km')::numeric is null or (x->>'km')::numeric not between 0.1 and 9999 or (x->>'km')::numeric is distinct from (args->>'previewKm')::numeric then raise exception 'Distance changed. Check the map again.';end if;
 km:=(x->>'km')::numeric*case when rt then 2 else 1 end;
 if extract(epoch from b-a)<(args->>'seconds')::numeric*(case when rt then 2 else 1 end) then raise exception 'Allow more time for this drive. Change your end time.';end if;
 select * into strict v from public.vehicles where id=(args->>'car')::uuid and id=any(s.cars) and owner_id=s.uid and active and per_km_rate>0 for share;
 perform pg_advisory_xact_lock(hashtextextended(v.id::text,13));
 if not sb51.slot_free(v.id,a,b) then raise exception 'Car just reserved. Check availability again.';end if;
 total:=round(v.base_price+km*v.per_km_rate,2);adv:=round(total*0.05,2);
 if total is distinct from (args->>'total')::numeric or adv<=0 or p.business_name is distinct from args->>'brand' or s.terms is distinct from args->>'terms' then raise exception 'Quote changed. Reload before paying.';end if;
 if coalesce(args->>'phone','') !~ '^[6-9][0-9]{9}$' or coalesce(length(trim(args->>'name')),0) not between 2 and 80 or
 coalesce(length(trim(args->>'pickup')),0) not between 2 and 160 or coalesce(length(trim(args->>'destination')),0) not between 2 and 160 or args->>'agree' is distinct from 'true' then raise exception 'Check passenger details and terms';end if;
 perform pg_advisory_xact_lock(hashtextextended(s.uid::text,14));
 delete from sb51.requests where uid=s.uid and state='hold' and created<now()-interval '7 days';
 if (select count(*) from sb51.requests where uid=s.uid and phone=args->>'phone' and created>now()-interval '1 hour')>=4 or
 (select count(*) from sb51.requests where uid=s.uid and car=v.id and created>now()-interval '10 minutes')>=10 then raise exception 'Too many requests. Contact the operator.';end if;
 q:=jsonb_build_object('route_map',jsonb_build_object('points',args->'points','meters',args->'meters','seconds',args->'seconds'),'paymentRef',replace(gen_random_uuid()::text,'-',''),'brand',p.business_name,'phone',p.phone,'upi',p.upi_id,'terms',s.terms,'route',x,'car',v.name,'type',args->>'type','km',km,'base',v.base_price,'rate',v.per_km_rate,'total',total,'advance',adv,'due',total-adv);
 insert into sb51.requests(uid,car,starts,ends,quote,rider,phone,pickup,destination) values(s.uid,v.id,a,b,q,trim(args->>'name'),args->>'phone',trim(args->>'pickup'),trim(args->>'destination')) returning * into r;
 return jsonb_build_object('token',r.token);
end $$;

revoke all on function sb51.web14(text,jsonb,boolean) from public,anon,authenticated;
create or replace function public.connect_guest(op text,args jsonb) returns jsonb language sql security definer set search_path='' as $$
 select sb51.web14(op,args,false)
$$;
revoke all on function public.connect_guest(text,jsonb) from public;
grant execute on function public.connect_guest(text,jsonb) to anon,authenticated,service_role;
create or replace function public.connect_map_hold(args jsonb) returns jsonb language sql security definer set search_path='' as $$
 select sb51.web14('hold',args,true)
$$;
revoke all on function public.connect_map_hold(jsonb) from public,anon,authenticated;
grant execute on function public.connect_map_hold(jsonb) to service_role;
create or replace function public.connect_owner(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); s sb51.sites; r sb51.requests; v public.vehicles; p public.profiles; c uuid; b public.bookings;
 q jsonb; x jsonb; ps jsonb; d date:=(now() at time zone 'Asia/Kolkata')::date; n text; ids uuid[]; t uuid; msg text:=trim(args->>'message');
begin
 if u is null or sb51.mode() is distinct from 'approved' then raise exception 'Approved account required';end if;
 select * into strict p from public.profiles where id=u;
 insert into sb51.sites(uid) values(u) on conflict do nothing;
 if op='save' then
 if not (sb51.allowed('new_booking') and sb51.allowed('payments') and sb51.allowed('receipts')) then raise exception 'Online bookings restricted';end if;
 if jsonb_typeof(args->'routes') is distinct from 'array' or jsonb_array_length(args->'routes') not between 0 and 100 or coalesce(length(trim(args->>'terms')),0) not between 5 and 1200 then raise exception 'Add cancellation terms';end if;
 for x in select value from jsonb_array_elements(args->'routes') loop
 if coalesce(length(trim(x->>'from')),0) not between 2 and 70 or coalesce(length(trim(x->>'to')),0) not between 2 and 70 or
 coalesce(x->>'km','') !~ '^[0-9]{1,4}(\.[0-9])?$' or (x->>'km')::numeric<=0 or x - 'from' - 'to' - 'km' <> '{}' or jsonb_typeof(x->'from')<>'string' or jsonb_typeof(x->'to')<>'string' then raise exception 'Check route names and one-way km';end if;
 end loop;
 select array_agg(id) into ids from public.vehicles where owner_id=u and active and per_km_rate>0 and (args->'cars') ? id::text;
 if ids is null or coalesce(p.upi_id,'') !~ '^[a-zA-Z0-9._-]{2,128}@[a-zA-Z0-9.-]{2,64}$' or nullif(trim(p.business_name),'') is null or nullif(trim(p.phone),'') is null then raise exception 'Set business name, phone, merchant UPI and select a priced car';end if;
 if args->>'logo' is not null and (length(args->>'logo')>95000 or args->>'logo' !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then raise exception 'Choose a smaller logo';end if;
 update sb51.sites set logo=args->>'logo',live=true,cars=ids,routes=args->'routes',terms=args->>'terms' where uid=u;
 elsif op='pause' then update sb51.sites set live=false where uid=u;
 elsif op='list' then null;
 else
 select * into strict r from sb51.requests where uid=u and review_id=(args->>'token')::uuid for update;
 if op='proof' then raise exception 'Screenshots unavailable';end if;
 if r.state not in ('review','clarify','dispute','hold') then raise exception 'Already processed. Refresh.';end if;
 if op='confirm' then
 if r.state<>'review' or r.utr is null or r.utr is distinct from args->>'utr' or args->>'credit' is distinct from 'true' or args->>'matched' is distinct from 'true' then raise exception 'Verify amount and bank reference';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||r.utr,13));
 if exists(select from public.payments where owner_id=u and reference=r.utr and mode='upi') then raise exception 'Payment already recorded';end if;
 perform pg_advisory_xact_lock(hashtextextended(r.car::text,13));
 if r.starts<=now() or not sb51.slot_free(r.car,r.starts,r.ends,r.token) then raise exception 'Slot unavailable. Contact customer and arrange refund.';end if;
 select * into strict v from public.vehicles where id=r.car and owner_id=u and active for share;
 q:=r.quote;
 update sb51.requests set state='confirmed',until_at=now() where token=r.token;
 insert into public.customers(owner_id,name,phone) values(u,r.rider,r.phone) returning id into c;
 loop
 n:=public.allocate_booking_number(d);
 exit when not exists(select from public.bookings where owner_id=u and booking_number=n);
 end loop;
 ps:=jsonb_build_object('fare_type','base_km','rate',q->'rate','base_price',q->'base','min_km',0,'free_km',0,'fixed_price',0,'estimated_km',q->'km','one_way_distance',(q#>>'{route,km}')::numeric,'repositioning_km',0,'distance_input_mode','one_way','booking_fee',0,'discount_type','fixed','discount_value',0,'gst_enabled',false,'gst_rate',0,'gst_type','cgst_sgst','captured_at',r.created);
 if q ? 'route_map' then ps:=ps||jsonb_build_object('route_map',q->'route_map');end if;
 insert into public.bookings(owner_id,vehicle_id,customer_id,start_at,end_at,pickup,drop_place,booking_number,booking_date,trip_type,journey_type,fare_type,base_price,rate,estimated_km,one_way_distance,estimated_fare,pricing_snapshot,submission_key,note)
 values(u,r.car,c,r.starts,r.ends,(q#>>'{route,from}')||' · '||r.pickup,(q#>>'{route,to}')||' · '||r.destination,n,d,q->>'type',case when q->>'type'='round_trip' then 'two_way' else 'one_way' end,'base_km',(q->>'base')::numeric,(q->>'rate')::numeric,(q->>'km')::numeric,(q#>>'{route,km}')::numeric,(q->>'total')::numeric,ps,'web-'||gen_random_uuid(),'Online booking • 5% fare advance') returning * into b;
 perform public.record_payment_transaction(b.id,jsonb_build_object('amount',q->'advance','category','adjustable_advance','allocation','fare','mode','upi','reference',r.utr,'note','5% advance on estimate of INR '||(q->>'total')||' · credited toward fare','paid_at',r.submitted,'paid_on',(r.submitted at time zone 'Asia/Kolkata')::date,'adjusts_bill',true,'is_advance',true,'idempotency_key','web-'||b.id));
 t:=public.receipt_link_v9(b.id);
 update sb51.requests set booking=b.id,customer=c,receipt=t,proof=null,message=null where token=r.token;
 insert into public.audit_logs(owner_id,entity_type,entity_id,action,new_value,performed_by) values(u,'booking',b.id,'booking_confirmed',jsonb_build_object('booking_number',n,'source','connect'),u::text);
 elsif op in ('dispute','clarify','refunded','declined') then
 if coalesce(length(msg),0) not between 3 and 250 or (op='refunded' and (r.utr is null or coalesce(args->>'refund','') !~ '^[0-9]{12}$')) then raise exception 'Add a reason and refund reference if applicable';end if;
 if r.state='hold' then raise exception 'Wait for a UTR or let the hold expire';end if;
 update sb51.requests set state=op,message=msg,until_at=now(),refund_ref=case when op='refunded' then args->>'refund' end,proof=case when op in ('refunded','declined') then null else proof end where token=r.token;
 else raise exception 'Unknown action';end if;
 end if;
 select * into strict s from sb51.sites where uid=u;
 return jsonb_build_object('site',to_jsonb(s)-'uid','brand',p.business_name,'phone',p.phone,'upi',p.upi_id,
 'fleet',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'base',base_price,'rate',per_km_rate) order by name) from public.vehicles where owner_id=u and active),'[]'),
 'requests',coalesce((select jsonb_agg(
 (case when y.state='confirmed' then (to_jsonb(y)-'proof'-'uid') else
 jsonb_build_object('token',y.review_id,'utr',y.utr,'submitted',y.submitted,'created',y.created,'until_at',y.until_at,
 'state',y.state,'message',y.message,'refund_ref',y.refund_ref,'quote',jsonb_build_object('advance',y.quote->'advance','upi',y.quote->'upi')) end)
 ||jsonb_build_object('hasProof',false,'duplicate',exists(select from sb51.requests z where z.uid=u and z.utr=y.utr and z.token<>y.token),'number',bb.booking_number,'bookingStatus',bb.booking_status) order by y.created desc)
 from sb51.requests y left join public.bookings bb on bb.id=y.booking where y.uid=u and y.state<>'hold' and y.utr is not null),'[]'));
end $$;
revoke all on function public.connect_owner(text,jsonb) from public,anon;
grant execute on function public.connect_owner(text,jsonb) to authenticated;

commit;
