-- After deploying reminders, enabling Cron and pg_net, and setting Vault secrets.
do $$
begin
 if (select count(*) from vault.decrypted_secrets where name in ('sb_push_url','sb_push_key'))<>2 then raise exception 'Set both Vault secrets first'; end if;
 perform cron.schedule('safarbook-reminders','* * * * *',$job$
 select net.http_post(
 url:=(select decrypted_secret from vault.decrypted_secrets where name='sb_push_url'),
 headers:=jsonb_build_object('Content-Type','application/json','x-reminder-key',(select decrypted_secret from vault.decrypted_secrets where name='sb_push_key')),
 body:='{}'::jsonb,timeout_milliseconds:=50000);
 $job$);
end $$;
-- Pause separately with select cron.unschedule('safarbook-reminders');
