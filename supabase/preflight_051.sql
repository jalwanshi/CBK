-- Read-only. Use in SQL Editor before installing this update.
select
 exists(select 1 from auth.users u join auth.identities i on i.user_id=u.id
 where lower(u.email)='ankitnishad703@gmail.com' and u.email_confirmed_at is not null
 and i.provider='google' and lower(i.identity_data->>'email')=lower(u.email)
 and i.identity_data->>'email_verified'='true') as verified_google_admin,
 to_regclass('public.push_devices') is not null as push_006,
 to_regprocedure('public.void_early_invoice_v7(uuid,uuid,text,text,text)') is not null as lifecycle_007,
 to_regprocedure('public.owner_cleanup_v8(text,uuid,uuid,text,boolean)') is not null as reset_008,
 to_regprocedure('public.read_receipt_v9(uuid)') is not null as receipt_009,
 to_regprocedure('public.portal_v51(text,jsonb)') is not null as control_010,
 (select n.nspname from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pgcrypto') as crypto_schema;
