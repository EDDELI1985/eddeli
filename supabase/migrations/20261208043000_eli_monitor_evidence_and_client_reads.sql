create function private.eli_share_monitor_evidence() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.incident_service is null or new.diagnostic_state not in ('verified','blocked')
   or new.diagnostic_state is not distinct from old.diagnostic_state then return new; end if;
 insert into private.eli_operation_task(owner_id,id,objective,plan,step,state,evidence)
 values(new.owner_id,new.request_id,left(new.note,700),array['incidents'],
  case when new.diagnostic_state='verified' then 2 else 1 end,
  case when new.diagnostic_state='verified' then 'complete' else 'failed' end,
  jsonb_build_array(jsonb_build_object('herramienta','incidents','fecha',new.diagnostic_checked_at,
   'estado',case when new.diagnostic_state='verified' then 'verificada' else 'failed' end,
   'resultado',new.diagnostic_evidence,'codigo',new.diagnostic_evidence->>'sqlstate')))
 on conflict (owner_id,id) do nothing;
 return new;
exception when others then
 raise warning 'No se pudo vincular el informe operativo (SQLSTATE %)',sqlstate;
 return new;
end $$;
create trigger eli_share_monitor_evidence after update of diagnostic_state on private.eli_admin_memory
for each row execute function private.eli_share_monitor_evidence();

create function public.eli_client_information(p_topic text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 if p_topic='prices' then
  return coalesce((select jsonb_agg(to_jsonb(row)) from (
   select servicio,precio from public.estudio_servicios order by orden,id limit 40
  ) row),'[]'::jsonb);
 elsif p_topic='academy' then
  return (select jsonb_build_object('matriculas_propias',count(*),'aprobadas',count(*) filter(where status='approved'))
   from public.enrollments where student_id=auth.uid());
 end if;
 raise invalid_parameter_value;
end $$;
revoke all on function public.eli_client_information(text) from public,anon,authenticated,service_role;
grant execute on function public.eli_client_information(text) to authenticated;
