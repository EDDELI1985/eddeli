alter table private.eli_admin_memory add column archived_at timestamptz;
alter table private.eli_admin_memory add column kind text not null default 'note' check(kind in ('note','task'));
alter table private.eli_admin_memory add column completed_at timestamptz;
create function public.eli_memory_manage(p_action text,p_id uuid default null,p_text text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare affected integer;
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 if p_action='task' then
  insert into private.eli_admin_memory(owner_id,request_id,note,kind) values(auth.uid(),p_id,btrim(p_text),'task') on conflict do nothing;
  return 'true';
 elsif p_action in ('edit','archive','complete') then
  update private.eli_admin_memory
  set note=case when p_action='edit' then btrim(p_text) else note end,
      archived_at=case when p_action='archive' then now() else archived_at end,
      completed_at=case when p_action='complete' then now() else completed_at end
  where owner_id=auth.uid() and request_id=p_id and archived_at is null and (p_action<>'complete' or (kind='task' and completed_at is null));
  get diagnostics affected=row_count;
  return to_jsonb(affected=1);
 elsif p_action in ('list','tasks','match') then
  return coalesce((select jsonb_agg(to_jsonb(row_data)) from (
   select request_id as id,note,kind,completed_at from private.eli_admin_memory m
   where m.owner_id=auth.uid() and archived_at is null
   and (p_action<>'tasks' or (kind='task' and completed_at is null))
   and (p_action<>'match' or (completed_at is null and to_tsvector('pg_catalog.spanish',note) @@ plainto_tsquery('pg_catalog.spanish',p_text)))
   order by created_at desc,request_id limit case when p_action='match' then 2 else 4 end
  ) row_data),'[]'::jsonb);
 end if;
 raise invalid_parameter_value;
end $$;
revoke all on function public.eli_memory_manage(text,uuid,text) from public,anon,authenticated;
grant execute on function public.eli_memory_manage(text,uuid,text) to authenticated;
create or replace function public.eli_memory_recent() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 return coalesce((select jsonb_agg(note order by created_at desc,request_id) from
 (select note,created_at,request_id from private.eli_admin_memory where owner_id=auth.uid() and archived_at is null order by created_at desc,request_id limit 3) m),'[]'::jsonb);
end $$;