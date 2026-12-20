-- SafarBook Connect. Run once after 012. No direct table access for clients.
begin;
create table sb51.sites(
 uid uuid primary key references public.profiles(id) on delete cascade,
 logo text, slug uuid unique not null default gen_random_uuid(), live boolean not null default false,
 routes jsonb not null default '[]', terms text not null default '', cars uuid[] not null default '{}');
create table sb51.requests(
 token uuid primary key default gen_random_uuid(), uid uuid not null references sb51.sites(uid) on delete cascade,
 car uuid not null, starts timestamptz not null, ends timestamptz not null,
 created timestamptz not null default now(), until_at timestamptz not null default now()+interval '10 minutes',
 state text not null default 'hold', quote jsonb not null, rider text not null, phone text not null,
 pickup text not null, destination text not null, utr text, proof text, message text, refund_ref text,
 customer uuid, booking uuid references public.bookings(id) on delete cascade, receipt uuid, submitted timestamptz);
create index on sb51.requests(uid,created desc);
create index on sb51.requests(car,until_at);
create unique index on sb51.requests(uid,utr) where state in ('confirmed','refunded');
revoke all on sb51.requests,sb51.sites from public,anon,authenticated;

create function sb51.slot_free(v uuid,a timestamptz,b timestamptz,skip_id uuid default null)
returns boolean language sql volatile set search_path='' as $$
select not exists(select from public.booking_vehicles where vehicle_id=v and status='confirmed' and assigned_start_at<b and assigned_end_at>a)
 and not exists(select from public.bookings where vehicle_id=v and status in ('confirmed','ongoing','completed') and start_at<b and end_at>a)
 and not exists(select from sb51.requests where car=v and state in ('hold','review') and until_at>now() and starts<b and ends>a and token is distinct from skip_id)
$$;
create function sb51.guard_hold() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='confirmed' then
 perform pg_advisory_xact_lock(hashtextextended(new.vehicle_id::text,13));
 if exists(select from sb51.requests where car=new.vehicle_id and state in ('hold','review') and until_at>now() and starts<new.assigned_end_at and ends>new.assigned_start_at)
 then raise exception 'Online booking under review. Open More / Online bookings.';end if;
 end if;
 return new;
end $$;
create trigger connect_hold before insert or update of assigned_start_at,assigned_end_at,vehicle_id,status on public.booking_vehicles for each row execute function sb51.guard_hold();

create function public.connect_guest(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
 if args->>'proof' is not null and (length(args->>'proof')>300000 or args->>'proof' !~ '^data:image/jpeg;base64,[a-zA-Z0-9+/=]+$') then raise exception 'Use a smaller JPEG proof';end if;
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
 if op='site' then return jsonb_build_object('logo',s.logo,'brand',p.business_name,'phone',p.phone,'routes',s.routes,'terms',s.terms);end if;
 a:=(args->>'start')::timestamptz;b:=(args->>'end')::timestamptz;
 if a is null or b is null or a<now()+interval '45 minutes' or b<=a or b>a+interval '30 days' or a>now()+interval '2 years' then raise exception 'Choose a future trip at least 45 minutes ahead, up to 30 days long.';end if;
 select value into strict x from jsonb_array_elements(s.routes) where value=args->'route';
 rt:=coalesce(args->>'type','')='round_trip';
 if coalesce(args->>'type','') not in ('one_way','round_trip') then raise exception 'Choose trip type';end if;
 km:=(x->>'km')::numeric * case when rt then 2 else 1 end;
 if op='cars' then return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'seats',seats,'rate',per_km_rate,'base',base_price,'available',sb51.slot_free(id,a,b)) order by name)
 from public.vehicles where owner_id=s.uid and id=any(s.cars) and active and per_km_rate>0),'[]');end if;
 if op is distinct from 'hold' then raise exception 'Unknown operation';end if;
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
 q:=jsonb_build_object('paymentRef',replace(gen_random_uuid()::text,'-',''),'brand',p.business_name,'phone',p.phone,'upi',p.upi_id,'terms',s.terms,'route',x,'car',v.name,'type',args->>'type','km',km,'base',v.base_price,'rate',v.per_km_rate,'total',total,'advance',adv,'due',total-adv);
 insert into sb51.requests(uid,car,starts,ends,quote,rider,phone,pickup,destination) values(s.uid,v.id,a,b,q,trim(args->>'name'),args->>'phone',trim(args->>'pickup'),trim(args->>'destination')) returning * into r;
 return jsonb_build_object('token',r.token);
end $$;
revoke all on function public.connect_guest(text,jsonb) from public;
grant execute on function public.connect_guest(text,jsonb) to anon,authenticated;

create function public.connect_owner(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); s sb51.sites; r sb51.requests; v public.vehicles; p public.profiles; c uuid; b public.bookings;
 q jsonb; x jsonb; ps jsonb; d date:=(now() at time zone 'Asia/Kolkata')::date; n text; ids uuid[]; t uuid; msg text:=trim(args->>'message');
begin
 if u is null or sb51.mode() is distinct from 'approved' then raise exception 'Approved account required';end if;
 select * into strict p from public.profiles where id=u;
 insert into sb51.sites(uid) values(u) on conflict do nothing;
 if op='save' then
 if not (sb51.allowed('new_booking') and sb51.allowed('payments') and sb51.allowed('receipts')) then raise exception 'Online bookings restricted';end if;
 if jsonb_typeof(args->'routes') is distinct from 'array' or jsonb_array_length(args->'routes') not between 1 and 100 or coalesce(length(trim(args->>'terms')),0) not between 5 and 1200 then raise exception 'Add routes and cancellation terms';end if;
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
 select * into strict r from sb51.requests where uid=u and token=(args->>'token')::uuid for update;
 if op='proof' then return to_jsonb(r.proof);end if;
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
 'requests',coalesce((select jsonb_agg((to_jsonb(y)-'proof'-'uid')||jsonb_build_object('hasProof',y.proof is not null,'duplicate',exists(select from sb51.requests z where z.uid=u and z.utr=y.utr and z.token<>y.token),'number',bb.booking_number,'bookingStatus',bb.booking_status) order by y.created desc)
 from sb51.requests y left join public.bookings bb on bb.id=y.booking where y.uid=u and (y.state<>'hold' or y.until_at>now() or y.created>now()-interval '1 hour')),'[]'));
end $$;
revoke all on function public.connect_owner(text,jsonb) from public,anon;
grant execute on function public.connect_owner(text,jsonb) to authenticated;
create or replace function public.read_receipt_v9(p_token uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('brand',coalesce(nullif(p.business_name,''),p.full_name),'car',v.name,
'end_at',b.end_at,'trip_type',b.trip_type,'one_way_distance',b.one_way_distance,'operator_phone',p.phone,'operator_logo',(select logo from sb51.sites where uid=b.owner_id),'online',(select jsonb_build_object('rider',rider,'payment_no',(select receipt_number from public.payments where booking_id=b.id and idempotency_key='web-'||b.id),'advance',quote->'advance','terms',quote->'terms','total',quote->'total','utr',right(utr,4),'submitted',submitted,'km',quote->'km','rate',quote->'rate','base',quote->'base','type',quote->'type') from sb51.requests where booking=b.id and customer=b.customer_id),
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
where exists(select from sb51.members m cross join sb51.config c where m.uid=b.owner_id and m.state not in ('suspended','blocked','rejected') and not ('receipts'=any(m.disabled||c.disabled))) and r.token=p_token and r.expires>now() and r.customer_id=b.customer_id and b.booking_status='confirmed' and b.archived_at is null
$$;
create function public.connect_notices() returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',md5(r.token::text||r.submitted::text),'owner',r.uid,'message','Check the advance in your bank before confirming the trip.','online',true)), '[]')
from sb51.requests r join sb51.members m on m.uid=r.uid
where m.state='approved' and r.state='review' and r.submitted>now()-interval '30 minutes'
$$;
revoke all on function public.connect_notices() from public,anon,authenticated;
grant execute on function public.connect_notices() to service_role;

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
        'reference', case when p.mode='upi' and p.reference ~ '^[0-9]{12}$' and p.idempotency_key='web-'||p.booking_id then 'UTR ••••'||right(p.reference,4) end,
        'is_advance', p.is_advance,
        'transaction_status', p.transaction_status,
        'note', (select '5% advance on original estimate of INR '||(quote->>'total')||' · adjusted against fare' from sb51.requests where booking=p.booking_id and p.idempotency_key='web-'||p.booking_id)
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
