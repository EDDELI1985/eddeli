create function public.eli_find_operation_tasks(p_query text)
returns table(id uuid,objective text,state text)
language sql stable security definer set search_path='' as $$
 select t.id,t.objective,t.state
 from private.eli_operation_task t
 where t.owner_id=auth.uid()
 and (private.eli_control_is_owner() or (private.whatseli_can_manage_agenda()
   and exists(select 1 from private.whatseli_agenda_checkin_config c where c.user_id=auth.uid())))
 and length(btrim(p_query)) between 3 and 150
 and (position(lower(btrim(p_query)) in lower(t.objective))>0
   or to_tsvector('pg_catalog.spanish',t.objective) @@ plainto_tsquery('pg_catalog.spanish',p_query))
 order by (lower(t.objective)=lower(btrim(p_query))) desc,t.updated_at desc limit 5
$$;
revoke all on function public.eli_find_operation_tasks(text) from public,anon,authenticated,service_role;
grant execute on function public.eli_find_operation_tasks(text) to authenticated;
