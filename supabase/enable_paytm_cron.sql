-- Optional after 015 and deployment. Requires pg_cron and pg_net.
select cron.schedule('safarbook-paytm','* * * * *',$job$
 select net.http_post(
   url:='https://ashthrbatpswvqldpqmv.supabase.co/functions/v1/paytm',
   headers:='{"Content-Type":"application/json"}'::jsonb,
   body:=jsonb_build_object('op','check','order',order_id),
   timeout_milliseconds:=25000)
 from sb51.pg_orders where state='pending' and created>now()-interval '24 hours'
 and (checked is null or checked<now()-case when created>now()-interval '15 minutes'
 then interval '45 seconds' else interval '30 minutes' end)
 order by checked asc nulls first limit 10
$job$);
-- To stop, run select cron.unschedule('safarbook-paytm');
