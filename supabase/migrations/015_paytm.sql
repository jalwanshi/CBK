-- SafarBook 5.3. Apply once after 014. Paytm is opt-in. No secret keys in SQL.
begin;
create table sb51.pg_merchants(
 uid uuid primary key references public.profiles(id) on delete cascade,
 mid text unique not null check(mid ~ '^[a-zA-Z0-9]{6,30}$'),
 environment text not null check(environment in ('stage','live')),
 enabled boolean not null default false
);
create table sb51.pg_orders(
 order_id text primary key default 'SB'||replace(gen_random_uuid()::text,'-',''),
 request_id uuid unique references sb51.requests(token) on delete set null,
 uid uuid not null references public.profiles(id) on delete cascade,
 slug uuid not null, mid text not null, environment text not null,
 amount numeric(12,2) not null check(amount>0),
 created timestamptz not null default now(), checked timestamptz,
 state text not null default 'ready' check(state in ('ready','pending','failed','paid','test','review','refunded')),
 txn text, bank_ref text, note text, refund text, verified timestamptz,
 unique(environment,mid,txn)
);
create index pg_pending on sb51.pg_orders(checked) where state='pending';
revoke all on sb51.pg_orders,sb51.pg_merchants from public,anon,authenticated,service_role;

create function sb51.pg_open(u uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from sb51.members m cross join sb51.config c
 join sb51.sites s on s.uid=u where m.uid=u and m.state='approved' and s.live and not c.maintenance
 and not ((m.disabled||c.disabled) && array['new_booking','receipts','payments','customers','booking_vehicles'])
 and (m.booking_limit=0 or m.booking_limit>(select count(*) from public.bookings where owner_id=u)))
$$;
revoke all on function sb51.pg_open(uuid) from public,anon,authenticated;

-- Connect uses the existing route measurement and fare calculation. A hold belongs
-- to one payment channel throughout its life, including after a browser refresh.
create or replace function public.connect_map_hold(args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare j jsonb; r sb51.requests; m sb51.pg_merchants;
begin
 j:=sb51.web14('hold',args,true);
 if args->>'channel'='paytm' then
  select * into strict r from sb51.requests where token=(j->>'token')::uuid;
  select * into m from sb51.pg_merchants where uid=r.uid and enabled for share;
  if not found or m.environment is distinct from args->>'environment' then raise exception 'Payment settings changed. Refresh before paying.'; end if;
  insert into sb51.pg_orders(request_id,uid,slug,mid,environment,amount)
  values(r.token,r.uid,(args->>'slug')::uuid,m.mid,m.environment,(r.quote->>'advance')::numeric);
  update sb51.requests set quote=(quote-'upi')||jsonb_build_object('gateway','paytm') where token=r.token;
 end if;
 return j;
end $$;
revoke all on function public.connect_map_hold(jsonb) from public,anon,authenticated;
grant execute on function public.connect_map_hold(jsonb) to service_role;

create or replace function public.connect_guest(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare j jsonb; o sb51.pg_orders;
begin
 if op in ('submit','release') and exists(select from sb51.pg_orders where request_id=(args->>'token')::uuid)
 then raise exception 'Paytm order active. Check its payment status instead.'; end if;
 j:=sb51.web14(op,args,false);
 if op='site' then
  return j||jsonb_build_object('paytm',(select environment from sb51.pg_merchants m join sb51.sites s using(uid) where s.slug=(args->>'slug')::uuid and m.enabled));
 elsif op='status' then
  select * into o from sb51.pg_orders where request_id=(args->>'token')::uuid;
  if found then
   return (j-'utr')||jsonb_build_object('gateway',jsonb_build_object('state',o.state,'order',o.order_id,'environment',o.environment,'reference',right(o.txn,6),'refund',right(o.refund,6)));
  end if;
 end if;
 return j;
end $$;
revoke all on function public.connect_guest(text,jsonb) from public;
grant execute on function public.connect_guest(text,jsonb) to anon,authenticated,service_role;

-- Only the deployment administrator can provision MID-to-owner bindings.
-- Owner controls whether the provisioned option appears to customers.
create function public.paytm_desk(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); m sb51.pg_merchants; ref text:=trim(args->>'reference');
begin
 if u is null or sb51.mode() is distinct from 'approved' or not sb51.allowed('payments') then raise exception 'Approved merchant required'; end if;
 if op='toggle' then
  update sb51.pg_merchants set enabled=(args->>'enabled')::boolean where uid=u and right(mid,4)=args->>'suffix' and environment=args->>'environment';
  if not found then raise exception 'Refresh merchant settings';end if;
 elsif op='refund' then
  if coalesce(ref,'') !~ '^[a-zA-Z0-9_-]{6,64}$' then raise exception 'Enter the completed refund reference'; end if;
  update sb51.pg_orders set state='refunded',refund=ref where uid=u and order_id=args->>'order' and state='review' and environment='live' and txn is not null;
  if not found then raise exception 'Refresh payment history';end if;
 elsif op<>'list' then raise exception 'Unknown action';end if;
 select * into m from sb51.pg_merchants where uid=u;
 return jsonb_build_object('owner',u,'enabled',coalesce(m.enabled,false),'suffix',right(m.mid,4),'environment',m.environment,
 'orders',coalesce((select jsonb_agg(to_jsonb(x)) from (
 select o.order_id,o.amount,o.created,o.environment,o.state,o.txn,o.bank_ref,o.refund,o.note,b.booking_number,b.id booking
 from sb51.pg_orders o left join sb51.requests r on r.token=o.request_id left join public.bookings b on b.id=r.booking and b.owner_id=o.uid
 where o.uid=u and o.state<>'ready' order by (o.state='review') desc,o.created desc limit 100
 ) x),'[]'));
end $$;
revoke all on function public.paytm_desk(text,jsonb) from public,anon;
grant execute on function public.paytm_desk(text,jsonb) to authenticated;

-- Do not impersonate a signed-in owner. The service-only job derives ownership
-- from the locked order. The same booking slot triggers and number sequences apply.
create function sb51.post_pg(o sb51.pg_orders) returns void language plpgsql set search_path='' as $$
declare
 r sb51.requests; u uuid:=o.uid; q jsonb; ps jsonb; c uuid; b public.bookings; n text; seq integer; prefix text;
 d date:=(now() at time zone 'Asia/Kolkata')::date; fy text; rc text; t uuid; pid uuid;
 ref text:=coalesce(nullif(o.bank_ref,''),'PTM-'||o.txn);
begin
 select * into strict r from sb51.requests where token=o.request_id and uid=u for update;
 perform 1 from sb51.members where uid=u for update;
 perform pg_advisory_xact_lock(hashtextextended(u::text||ref,13));
 perform pg_advisory_xact_lock(hashtextextended(r.car::text,13));
 if r.state<>'hold' or r.until_at<=clock_timestamp() or r.starts<=now() or o.environment<>'live'
 or r.quote->>'gateway' is distinct from 'paytm' or (r.quote->>'advance')::numeric is distinct from o.amount
 or not sb51.pg_open(u) or not exists(select from sb51.sites s join sb51.pg_merchants m using(uid)
 where s.uid=u and s.slug=o.slug and r.car=any(s.cars) and m.mid=o.mid and m.environment=o.environment)
 or not exists(select from public.vehicles where owner_id=u and id=r.car and active for share)
 or not sb51.slot_free(r.car,r.starts,r.ends,r.token)
 or exists(select from public.payments where owner_id=u and mode='upi' and reference=ref)
 then raise exception 'Payment needs review';end if;
 q:=r.quote;
 update sb51.requests set state='confirmed',until_at=now(),submitted=o.verified,utr=ref where token=r.token;
 insert into public.customers(owner_id,name,phone) values(u,r.rider,r.phone) returning id into c;
 loop
  update public.profiles set next_booking_seq=next_booking_seq+1 where id=u returning next_booking_seq-1,coalesce(nullif(trim(booking_prefix),''),'BK') into strict seq,prefix;
  n:=prefix||'-'||extract(year from d)::text||'-'||lpad(seq::text,greatest(4,length(seq::text)),'0');
  exit when not exists(select from public.bookings where owner_id=u and booking_number=n);
 end loop;
 ps:=jsonb_build_object('fare_type','base_km','rate',q->'rate','base_price',q->'base','min_km',0,'free_km',0,'fixed_price',0,'estimated_km',q->'km','one_way_distance',(q#>>'{route,km}')::numeric,'repositioning_km',0,'distance_input_mode','one_way','booking_fee',0,'discount_type','fixed','discount_value',0,'gst_enabled',false,'gst_rate',0,'gst_type','cgst_sgst','captured_at',r.created);
 if q ? 'route_map' then ps:=ps||jsonb_build_object('route_map',q->'route_map');end if;
 insert into public.bookings(owner_id,vehicle_id,customer_id,start_at,end_at,pickup,drop_place,booking_number,booking_date,trip_type,journey_type,fare_type,base_price,rate,estimated_km,one_way_distance,estimated_fare,pricing_snapshot,submission_key,note)
 values(u,r.car,c,r.starts,r.ends,(q#>>'{route,from}')||' · '||r.pickup,(q#>>'{route,to}')||' · '||r.destination,n,d,q->>'type',case when q->>'type'='round_trip' then 'two_way' else 'one_way' end,'base_km',(q->>'base')::numeric,(q->>'rate')::numeric,(q->>'km')::numeric,(q#>>'{route,km}')::numeric,(q->>'total')::numeric,ps,'web-'||gen_random_uuid(),'Paytm • 5% fare advance') returning * into b;
 fy:=public.indian_financial_year(d);
 insert into public.receipt_sequences(owner_id,fy,last_seq) values(u,fy,1)
 on conflict on constraint receipt_sequences_pkey do update set last_seq=public.receipt_sequences.last_seq+1 returning last_seq into seq;
 rc:='RCP/'||fy||'/'||lpad(seq::text,greatest(4,length(seq::text)),'0');
 insert into public.payments(owner_id,booking_id,customer_id,receipt_number,category,allocation,amount,mode,paid_on,paid_at,reference,note,adjusts_bill,is_advance,transaction_status,idempotency_key,recorded_by)
 values(u,b.id,c,rc,'adjustable_advance','fare',o.amount,'upi',d,o.verified,ref,'Paytm UPI • 5% fare advance',true,true,'completed','web-'||b.id,'Paytm') returning id into pid;
 insert into public.receipt_links_v9(booking_id,customer_id,expires) values(b.id,c,now()+interval '30 days') returning token into t;
 update sb51.requests set booking=b.id,customer=c,receipt=t where token=r.token;
 insert into public.audit_logs(owner_id,entity_type,entity_id,action,new_value,performed_by) values
 (u,'booking',b.id,'booking_confirmed',jsonb_build_object('booking_number',n,'source','paytm','order',o.order_id),'Paytm'),
 (u,'payment',pid,'adjustable_advance',jsonb_build_object('booking_id',b.id,'receipt_number',rc,'amount',o.amount,'mode','upi','allocation','fare'),'Paytm');
end $$;
revoke all on function sb51.post_pg(sb51.pg_orders) from public,anon,authenticated;

-- Only the Edge Function may call these operations. The client cannot supply
-- a settlement amount, owner, merchant ID or transaction result.
create function public.paytm_edge(op text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare o sb51.pg_orders; r sb51.requests; result text:=args->>'result'; message text; tx text:=args->>'txn';
begin
 if op in ('start','prepare') then
  select * into strict o from sb51.pg_orders where request_id=(args->>'token')::uuid for update;
 else
  select * into strict o from sb51.pg_orders where order_id=args->>'order' for update;
 end if;
 if op in ('start','prepare') then
  if o.state<>'ready' or o.request_id is null then raise exception 'Check the existing order';end if;
  select * into strict r from sb51.requests where token=o.request_id and uid=o.uid for update;
  if r.state<>'hold' or r.until_at<now()+interval '30 seconds' or not sb51.pg_open(o.uid)
   or not exists(select from sb51.pg_merchants where uid=o.uid and mid=o.mid and enabled and environment=o.environment)
   then raise exception 'Payment window closed';end if;
  if op='start' then
  update sb51.pg_orders set state='pending',checked=now() where order_id=o.order_id returning * into o;
  end if;
 elsif op='check' then
  if o.state not in ('pending','failed') or (o.checked>now()-interval '6 seconds' and coalesce(args->>'callback','')<>'yes') then
   return jsonb_build_object('state',o.state,'slug',o.slug,'order',o.order_id,'skip',true,'mid',o.mid,'environment',o.environment);
  end if;
  update sb51.pg_orders set checked=now() where order_id=o.order_id;
 elsif op='finish' then
  if o.state in ('paid','review','test','refunded') then return jsonb_build_object('state',o.state);end if;
  if o.state not in ('pending','failed') or o.mid is distinct from args->>'mid' or o.environment is distinct from args->>'environment' then raise exception 'Bad order'; end if;
  if result='failed' then
    update sb51.pg_orders set state='failed' where order_id=o.order_id;
    update sb51.requests set until_at=now() where token=o.request_id and state='hold';
    return jsonb_build_object('state','failed');
  end if;
  if result is distinct from 'success' or coalesce(tx,'') !~ '^[a-zA-Z0-9_-]{1,80}$' then raise exception 'Bad result';end if;
  if (args->>'amount')::numeric is distinct from o.amount or args->>'mode' is distinct from 'UPI'
    or args->>'currency' is distinct from 'INR' or args->>'refunded' is distinct from 'no' then message:='Check amount, mode or refund in Paytm';end if;
  begin
   update sb51.pg_orders set txn=tx,bank_ref=nullif(args->>'bank',''),verified=clock_timestamp()
   where order_id=o.order_id returning * into o;
  exception when unique_violation then message:='Duplicate Paytm reference. Investigate before refunding.';
  end;
  if o.environment='stage' then
   result:='test';message:='Sandbox only. No real booking or charge.';
  elsif message is null then
   begin
    perform sb51.post_pg(o);
    result:='paid';
   exception when others then
    message:=case when sqlstate='P0001' then 'Check availability or payment reference. No booking posted.' else 'Posting needs review ('||sqlstate||').' end;
    result:='review';
   end;
  else result:='review'; end if;
  if result<>'paid' then update sb51.requests set until_at=now() where token=o.request_id and state='hold';end if;
  update sb51.pg_orders set state=result,note=message where order_id=o.order_id;
  return jsonb_build_object('state',result);
 else raise exception 'Unknown action';end if;
 return jsonb_build_object('order',o.order_id,'state',o.state,'amount',o.amount,'mid',o.mid,'environment',o.environment,'slug',o.slug);
end $$;
revoke all on function public.paytm_edge(text,jsonb) from public,anon,authenticated;
grant execute on function public.paytm_edge(text,jsonb) to service_role;

-- Preserve the existing public receipt policy and expose only a display label.
alter function public.read_receipt_v9(uuid) set schema sb51;
revoke all on function sb51.read_receipt_v9(uuid) from public,anon,authenticated;
create function public.read_receipt_v9(p_token uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case when j->'online'->>'advance' is not null and exists(select from public.receipt_links_v9 l join sb51.requests r on r.booking=l.booking_id join sb51.pg_orders o on o.request_id=r.token where l.token=p_token and o.state='paid')
 then jsonb_set(j,'{online,gateway}','"paytm"') else j end from (select sb51.read_receipt_v9(p_token) as j) a
$$;
revoke all on function public.read_receipt_v9(uuid) from public;
grant execute on function public.read_receipt_v9(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
