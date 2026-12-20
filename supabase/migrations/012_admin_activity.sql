-- After 010_control.sql and 011_admin_directory.sql
begin;
alter table sb51.feed add column if not exists replied_at timestamptz;
create index if not exists feed_kind_at_52 on sb51.feed(kind,at desc,id desc);
create or replace function public.activity_v52(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); t uuid:=(args->>'target')::uuid; v text:=trim(args->>'text');
 k text:=coalesce(args->>'kind',''); q text:=lower(trim(left(coalesce(args->>'q',''),100)));
 since_at timestamptz:=now()-make_interval(days=>nullif(args->>'days','')::int);
 cursor_at timestamptz:=(args->>'at')::timestamptz; cursor_id uuid:=(args->>'id')::uuid;
 r jsonb; owner_uid uuid;
begin
 if u is null or nullif(auth.jwt()->>'session_id','') is null or sb51.mode() in ('logout','suspended','blocked','maintenance') then raise exception 'Access unavailable';end if;
 if op='inbox' then
 return (select coalesce(jsonb_agg(z),'[]') from (select id,kind,body,at,reply from sb51.feed where (who=u and kind='support') order by coalesce(replied_at,at) desc,id desc limit 50)z);
 end if;
 if not sb51.is_admin() or sb51.mode()<>'approved' then raise exception 'Admin only';end if;
 if op='list' then
 select jsonb_build_object('open',(select count(*) from sb51.feed where kind='support' and reply is null),
 'rows',coalesce(jsonb_agg(z order by z.at desc,z.id desc),'[]')) into r from (
 select f.* from sb51.feed f
 where (t is null or f.who=t)
 and (since_at is null or f.at>=since_at)
 and (cursor_at is null or (f.at,f.id)<(cursor_at,cursor_id))
 and (k='' or f.kind=k or (k='open' and f.kind='support' and f.reply is null) or (k='resolved' and f.kind='support' and f.reply is not null))
 and (q='' or strpos(lower(concat_ws(' ',f.kind,f.body,f.reply)),q)>0)
 order by f.at desc,f.id desc limit 26) z;
 return r;
 end if;
 perform 1 from sb51.members where uid=u for update;
 if op='reply' then
 if coalesce(length(v),0) not between 1 and 500 then raise exception 'Enter a reply';end if;
 select who into owner_uid from sb51.feed where id=t and kind='support' and reply is null for update;
 if owner_uid is null then raise exception 'Ticket already closed or unavailable';end if;
 update sb51.feed set reply=v,replied_at=now() where id=t;
 insert into sb51.feed(who,kind,body) values(owner_uid,'notice','Support replied. Open your inbox.'),(owner_uid,'admin','Support ticket resolved');
 return 'true';
 end if;
 if t is null or t=u or exists(select from sb51.removed_accounts where uid=t) then raise exception 'Protected or removed account';end if;
 if coalesce(length(v),0) not between 3 and 240 then raise exception 'Enter 3–240 characters';end if;
 if op='note' then
 insert into sb51.feed(who,kind,body) values(t,'note',v);
 elsif op='freeze' and args->>'confirmation'='FREEZE' then
 if args->>'expected' in ('blocked','suspended') then raise exception 'Already restricted';end if;
 r:=public.admin_directory_v52('status',jsonb_build_object('id',t,'expected',args->>'expected','value','suspended','reason',v));
 if r is distinct from 'true'::jsonb then raise exception 'Cannot suspend';end if;
 r:=public.portal_v51('logout',jsonb_build_object('id',t,'value','Emergency freeze'));
 if r is distinct from 'true'::jsonb then raise exception 'Cannot sign out';end if;
 insert into sb51.feed(who,kind,body) values(t,'security','Emergency freeze applied');
 else raise exception 'Action unavailable';end if;
 return 'true';
end $$;
revoke all on function public.activity_v52(text,jsonb) from public,anon;
grant execute on function public.activity_v52(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
