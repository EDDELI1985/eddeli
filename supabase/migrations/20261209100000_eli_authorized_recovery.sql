create function private.eli_pending_authorized_recovery()
returns jsonb language sql set search_path='' as $$
 select jsonb_build_object('id',incident.request_id,'scope',incident.incident_service,
  'code',incident.diagnostic_evidence->>'sqlstate','solutions',solutions.items)
 from private.eli_admin_memory incident
 cross join lateral (
  select jsonb_agg(entry) as items from (
   select jsonb_build_object('id',history.request_id,'description',left(history.note,240),
    'code',history.diagnostic_evidence->'recovery'->>'code') as entry
   from private.eli_admin_memory history
   where history.owner_id=incident.owner_id and history.incident_service=incident.incident_service
    and history.diagnostic_state='verified' and history.completed_at is not null and history.archived_at is null
    and history.diagnostic_evidence->'recovery'->>'action'='retry_diagnostic'
   order by history.completed_at desc,history.request_id limit 5
  ) candidates
 ) solutions
 where private.eli_control_is_owner() and incident.owner_id=auth.uid()
  and incident.incident_service is not null and incident.diagnostic_state='blocked'
  and incident.archived_at is null and incident.completed_at is null and incident.diagnostic_retries=0
  and incident.diagnostic_evidence->>'sqlstate' in ('40001','40P01','55P03','57014')
  and solutions.items is not null
  and exists(select from private.eli_control_audit authorization where authorization.actor=incident.owner_id
   and authorization.request_id=incident.request_id and authorization.action like 'ELI37 autorización retry_diagnostic:%'
   and authorization.happened_at>clock_timestamp()-interval '30 minutes'
   and authorization.happened_at<=clock_timestamp())
 order by incident.diagnostic_checked_at nulls last,incident.request_id
 limit 1
$$;

create function private.eli_apply_authorized_recovery(p_incident uuid,p_solution uuid)
returns jsonb language plpgsql set search_path='' as $$
declare
 actor_id uuid := auth.uid();
 incident private.eli_admin_memory;
 history private.eli_admin_memory;
 approval private.eli_control_audit;
 result jsonb;
begin
 if not coalesce(private.eli_control_is_owner(),false) or actor_id is null then raise insufficient_privilege; end if;
 select * into incident from private.eli_admin_memory
  where owner_id=actor_id and request_id=p_incident for update;
 if not found or incident.diagnostic_state is distinct from 'blocked' or incident.diagnostic_retries<>0
  or incident.archived_at is not null or incident.completed_at is not null then
  return jsonb_build_object('estado','sin_incidente_activo');
 end if;
 select * into history from private.eli_admin_memory
  where owner_id=actor_id and request_id=p_solution and archived_at is null for share;
 if not found or history.diagnostic_state is distinct from 'verified' or history.completed_at is null
  or incident.incident_service is null or history.incident_service is distinct from incident.incident_service
  or coalesce(incident.diagnostic_evidence->>'sqlstate','') not in ('40001','40P01','55P03','57014')
  or history.diagnostic_evidence->'recovery'->>'code' is distinct from incident.diagnostic_evidence->>'sqlstate'
  or history.diagnostic_evidence->'recovery'->>'action' is distinct from 'retry_diagnostic' then
  return jsonb_build_object('estado','incompatible');
 end if;
 select * into approval from private.eli_control_audit
 where actor=actor_id and request_id=p_incident and action in
  ('ELI37 autorización retry_diagnostic:'||p_solution,'ELI37 revocación retry_diagnostic:'||p_solution)
 order by happened_at desc,id desc limit 1 for share;
 if not found or approval.action<>'ELI37 autorización retry_diagnostic:'||p_solution then
  return jsonb_build_object('estado','sin_autorizacion');
 end if;
 if approval.happened_at<=clock_timestamp()-interval '30 minutes' or approval.happened_at>clock_timestamp() then
  return jsonb_build_object('estado','autorizacion_caducada');
 end if;

 result:=public.eli_operational_repair('retry_diagnostic',p_incident);
 if result->>'estado'='reencolada' then
  insert into private.eli_control_audit(actor,request_id,action)
  values(actor_id,p_incident,'ELI37 selección verificada:'||p_solution||':'||(incident.diagnostic_evidence->>'sqlstate'));
 end if;
 return result;
end $$;

revoke all on function private.eli_pending_authorized_recovery(),private.eli_apply_authorized_recovery(uuid,uuid)
 from public,anon,authenticated,service_role;
