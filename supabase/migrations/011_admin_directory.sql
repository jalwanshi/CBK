-- SafarBook 5.1, after 010_control.sql. Reversible removal only.
begin;
create table if not exists sb51.removed_accounts(
 uid uuid primary key references auth.users(id) on delete cascade,
 removed_at timestamptz not null default now()
);
revoke all on sb51.removed_accounts from public,anon,authenticated;
create or replace function sb51.guard_removed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state is distinct from 'blocked' and exists(select 1 from sb51.removed_accounts where uid=new.uid)
 then raise exception 'Restore the account first';end if;
 return new;
end $$;
revoke all on function sb51.guard_removed() from public,anon,authenticated;
drop trigger if exists guard_removed on sb51.members;
create trigger guard_removed before update of state on sb51.members for each row execute function sb51.guard_removed();

create or replace function public.admin_directory_v52(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare target uuid:=(args->>'id')::uuid; result jsonb; current_state text;
begin
 if auth.uid() is null or not sb51.is_admin() or nullif(auth.jwt()->>'session_id','') is null
 or sb51.mode()<>'approved' then raise exception 'Admin only';end if;
 if op='dashboard' then
 result:=public.portal_v51('dashboard','{}');
 return result||jsonb_build_object('removed',coalesce((select jsonb_agg(uid) from sb51.removed_accounts),'[]'::jsonb));
 end if;
 if target is null or target=auth.uid() or exists(select from sb51.config where admin_id=target) then raise exception 'Protected account';end if;
 perform 1 from sb51.members where uid=auth.uid() for update;
 insert into sb51.members(uid) values(target) on conflict do nothing;
 select state into strict current_state from sb51.members where uid=target for update;
 if op='restore' then
 delete from sb51.removed_accounts where uid=target;
 if not found then raise exception 'Not in deleted users';end if;
 update sb51.members set note='Account restored. Awaiting admin approval.' where uid=target;
 insert into sb51.feed(who,kind,body) values(target,'admin','Account restored to blocked list');
 return 'true';
 end if;
 if exists(select from sb51.removed_accounts where uid=target) or current_state is distinct from (args->>'expected')
 then raise exception 'Status changed. Refresh and review again.';end if;
 if op='status' then return public.portal_v51('status',args);end if;
 if op is distinct from 'delete' or args->>'confirmation' is distinct from 'DELETE' then raise exception 'Confirmation required';end if;
 result:=public.portal_v51('status',args||jsonb_build_object('value','blocked'));
 if result is distinct from 'true'::jsonb then raise exception 'Could not block account';end if;
 update sb51.members set cutoff=now() where uid=target;
 insert into sb51.removed_accounts(uid) values(target);
 insert into sb51.feed(who,kind,body) values(target,'admin','Moved to deleted users');
 return 'true';
end $$;
revoke all on function public.admin_directory_v52(text,jsonb) from public,anon;
grant execute on function public.admin_directory_v52(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
