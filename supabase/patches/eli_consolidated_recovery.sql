-- Isolated candidate only. Adapted from 4d091d00. Never part of automatic migrations.
-- Existing V28 heartbeat, diagnostic loop and daily report must remain intact.
create function private.eli_pending_authorized_recovery(p_incident uuid)
returns jsonb language sql set search_path='' as $$
 select jsonb_build_object('id',incident.request_id,'scope',incident.incident_service,
  'code',incident.diagnostic_evidence->>'sqlstate','solutions',solutions.items)
 from private.eli_admin_memory incident
 cross join lateral (
  select jsonb_agg(entry) as items from (
   select jsonb_build_object('id',history.request_id,'description','Reintento de diagnóstico verificado',
    'code',history.diagnostic_evidence->'recovery'->>'code') as entry
   from private.eli_admin_memory history
   where history.owner_id=incident.owner_id and history.incident_service=incident.incident_service
    and history.diagnostic_state='verified' and history.completed_at is not null and history.archived_at is null
    and history.diagnostic_evidence->'recovery'->>'action'='retry_diagnostic'
    and history.diagnostic_evidence->'recovery'->>'code'=incident.diagnostic_evidence->>'sqlstate'
    and (select a.action='ELI37 autorización retry_diagnostic:'||history.request_id
           and a.happened_at>clock_timestamp()-interval '30 minutes' and a.happened_at<=clock_timestamp()
         from private.eli_control_audit a where a.actor=incident.owner_id and a.request_id=incident.request_id
         and a.action in ('ELI37 autorización retry_diagnostic:'||history.request_id,
                          'ELI37 revocación retry_diagnostic:'||history.request_id)
         order by a.happened_at desc,a.id desc limit 1) is true
   order by history.completed_at desc,history.request_id limit 5
  ) candidates
 ) solutions
 where private.eli_control_is_owner() and incident.owner_id=auth.uid()
  and incident.incident_service is not null and incident.incident_service not like 'V28/%' and incident.diagnostic_state='blocked'
  and incident.archived_at is null and incident.completed_at is null and incident.diagnostic_retries=0
  and incident.diagnostic_evidence->>'sqlstate' in ('40001','40P01','55P03','57014')
  and solutions.items is not null
  and incident.request_id=p_incident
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
  or incident.incident_service is null or incident.incident_service like 'V28/%' or history.incident_service is distinct from incident.incident_service
  or coalesce(incident.diagnostic_evidence->>'sqlstate','') not in ('40001','40P01','55P03','57014')
  or history.diagnostic_evidence->'recovery'->>'code' is distinct from incident.diagnostic_evidence->>'sqlstate'
  or history.diagnostic_evidence->'recovery'->>'action' is distinct from 'retry_diagnostic' then
  return jsonb_build_object('estado','incompatible');
 end if;
 select * into approval from private.eli_control_audit
 where actor=actor_id and request_id=p_incident and action in
  ('ELI37 autorización retry_diagnostic:'||p_solution,'ELI37 revocación retry_diagnostic:'||p_solution)
 order by happened_at desc,id desc limit 1 for share;
 if not found then
  if exists(select from private.eli_control_audit a where a.actor=actor_id and a.request_id=p_incident
   and a.action like 'ELI37 autorización retry_diagnostic:%') then
   return jsonb_build_object('estado','autorizacion_incompatible');
  end if;
  return jsonb_build_object('estado','sin_autorizacion');
 end if;
 if approval.action='ELI37 revocación retry_diagnostic:'||p_solution then
  return jsonb_build_object('estado','autorizacion_revocada');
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

revoke all on function private.eli_pending_authorized_recovery(uuid),private.eli_apply_authorized_recovery(uuid,uuid)
 from public,anon,authenticated,service_role;

-- Firma y comprobante de un solo uso, vinculado a la incidencia.
create function private.eli_dispatch_recovery_selection()
returns void language plpgsql set search_path='' as $$
declare
 actor_id uuid:=private.eli_owner_id();
 incident_id uuid;
 ticket uuid:=gen_random_uuid();
 expires bigint:=extract(epoch from clock_timestamp())::bigint+115;
 signing_secret text;
 worker_url text;
 gateway_key text;
 expired record;
begin
 if actor_id is null or not pg_try_advisory_xact_lock(60173837) then return; end if;
 for expired in
  select m.request_id from private.eli_admin_memory m join private.eli_control_audit a
   on a.actor=m.owner_id and a.request_id=m.request_id and a.action like 'ELI37 inicio:%'
  where m.owner_id=actor_id and m.diagnostic_state='blocked' and m.diagnostic_retries=0
   and a.happened_at<=clock_timestamp()-interval '2 minutes'
   and not exists(select from private.eli_control_audit d where d.actor=actor_id and d.request_id=m.request_id
    and d.action like 'ELI37 decisión:%')
  order by a.happened_at limit 4 for update of m skip locked
 loop
  insert into private.eli_control_audit(actor,request_id,action)
  values(actor_id,expired.request_id,'ELI37 decisión:seleccion_caducada');
  perform private.eli_send_private_notice('recovery-declined:'||expired.request_id,
   'ELI detuvo la reparación automática porque la selección no se completó a tiempo. Referencia '||expired.request_id||'.');
 end loop;
 select m.request_id into incident_id from private.eli_admin_memory m
 where m.owner_id=actor_id and m.diagnostic_state='blocked' and m.completed_at is null and m.archived_at is null
  and m.diagnostic_retries=0 and m.incident_service is not null
  and m.incident_service not like 'V28/%'
  and exists(select from private.eli_control_audit a where a.actor=actor_id and a.request_id=m.request_id
    and a.action like 'ELI37 autorización retry_diagnostic:%'
    and a.happened_at between clock_timestamp()-interval '30 minutes' and clock_timestamp())
  and m.diagnostic_evidence->>'sqlstate' in ('40001','40P01','55P03','57014')
  and not exists(select from private.eli_control_audit a where a.actor=actor_id and a.request_id=m.request_id
   and (a.action like 'ELI37 decisión:%' or a.action like 'ELI37 inicio:%'))
 order by m.diagnostic_checked_at,m.request_id
 limit 1 for update of m skip locked;
 if not found then return; end if;
 select decrypted_secret into signing_secret from vault.decrypted_secrets where name='eli_recovery_worker_signing_key';
 select decrypted_secret into worker_url from vault.decrypted_secrets where name='eli_recovery_worker_url';
 select decrypted_secret into gateway_key from vault.decrypted_secrets where name='eli_recovery_worker_gateway_key';
 if length(coalesce(signing_secret,''))<32 or worker_url is null or gateway_key is null
    or worker_url !~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/whatseli-chat$' then
  raise warning 'Selección autorizada de ELI sin configuración'; return;
 end if;
 insert into private.eli_control_audit(actor,request_id,action)
 values(actor_id,incident_id,'ELI37 inicio:'||ticket);
 perform net.http_post(worker_url,jsonb_build_object('incident',incident_id,'ticket',ticket,'expires',expires),
  headers=>jsonb_build_object('Authorization','Bearer '||gateway_key,'apikey',gateway_key,
   'Content-Type','application/json','X-ELI-Recovery-Proof',
   encode(extensions.hmac(actor_id||':'||incident_id||':'||ticket||':'||expires,signing_secret,'sha256'),'hex')),
  timeout_milliseconds=>19000);
end $$;

create function public.eli_recovery_exchange(
 p_phase text,p_incident uuid,p_ticket uuid,p_expires bigint,p_proof text,p_solution uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid:=private.eli_owner_id();
 now_epoch bigint:=extract(epoch from clock_timestamp())::bigint;
 signing_secret text;
 expected text;
 result jsonb;
 decision text;
begin
 if actor_id is null or p_incident is null or p_ticket is null or p_expires is null
  or p_expires<=now_epoch or p_expires>now_epoch+120 or coalesce(p_proof,'')!~'^[0-9a-f]{64}$'
  or p_phase not in ('claim','finish') or p_phase is null then raise insufficient_privilege; end if;
 select decrypted_secret into signing_secret from vault.decrypted_secrets where name='eli_recovery_worker_signing_key';
 if length(coalesce(signing_secret,''))<32 then raise insufficient_privilege; end if;
 expected:=encode(extensions.hmac(actor_id||':'||p_incident||':'||p_ticket||':'||p_expires,signing_secret,'sha256'),'hex');
 if extensions.hmac(p_proof,signing_secret,'sha256')<>extensions.hmac(expected,signing_secret,'sha256') then
  raise insufficient_privilege;
 end if;
 perform 1 from private.eli_admin_memory m where m.request_id=p_incident and m.owner_id=actor_id for update;
 if not found or not exists(select from private.eli_control_audit a where a.actor=actor_id
  and a.request_id=p_incident and a.action='ELI37 inicio:'||p_ticket) then raise insufficient_privilege; end if;
 if exists(select from private.eli_control_audit a where a.actor=actor_id
  and a.request_id=p_incident and a.action like 'ELI37 decisión:%') then
  return jsonb_build_object('estado','ya_procesada');
 end if;
 perform set_config('request.jwt.claim.sub',actor_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',actor_id,'role','authenticated')::text,true);
 if p_phase='claim' then
  if exists(select from private.eli_control_audit a where a.actor=actor_id and a.request_id=p_incident
      and a.action='ELI37 selección solicitada:'||p_ticket) then
   return jsonb_build_object('estado','ya_procesada');
  end if;
  insert into private.eli_control_audit(actor,request_id,action)
  values(actor_id,p_incident,'ELI37 selección solicitada:'||p_ticket);
  return jsonb_build_object('estado','seleccionar','incidente',private.eli_pending_authorized_recovery(p_incident));
 end if;
 if not exists(select from private.eli_control_audit a where a.actor=actor_id and a.request_id=p_incident
  and a.action='ELI37 selección solicitada:'||p_ticket) then raise insufficient_privilege; end if;
 result:=case when p_solution is null then jsonb_build_object('estado','sin_solucion_compatible')
              else private.eli_apply_authorized_recovery(p_incident,p_solution) end;
 decision:=result->>'estado';
 insert into private.eli_control_audit(actor,request_id,action)
 values(actor_id,p_incident,'ELI37 decisión:'||decision);
 if decision<>'reencolada' then
  perform private.eli_send_private_notice('recovery-declined:'||p_incident,
   format('ELI detuvo la reparación automática. Motivo: %s. Referencia %s.',
    case decision
     when 'sin_autorizacion' then 'permiso inexistente'
     when 'autorizacion_revocada' then 'permiso revocado'
     when 'autorizacion_caducada' then 'permiso caducado'
     when 'autorizacion_incompatible' then 'permiso para una solución distinta'
     when 'incompatible' then 'solución incompatible con la incidencia'
     when 'sin_solucion_compatible' then 'sin solución compatible verificada'
     else 'la incidencia ya no permite un reintento' end,p_incident));
 end if;
 return result;
end $$;

revoke all on function private.eli_dispatch_recovery_selection() from public,anon,authenticated,service_role;
revoke all on function public.eli_recovery_exchange(text,uuid,uuid,bigint,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.eli_recovery_exchange(text,uuid,uuid,bigint,text,uuid) to service_role;

-- Append to the existing five-minute runner once. A missing configuration
-- never affects the V28 heartbeat, V29 scanner or V30 goals.
do $attach$
declare f text:=pg_get_functiondef('private.eli_run_diagnostic_tasks()'::regprocedure);
 anchor constant text:=E' begin\n  perform private.eli_dispatch_daily_report();';
begin
 if cardinality(string_to_array(f,anchor))<>2 or strpos(f,'eli_dispatch_recovery_selection(')>0
    or strpos(f,'eli_v28_observe(')=0 then raise exception 'Expected V28 diagnostic runner'; end if;
 -- Separate exception blocks: a daily report error must not roll back
 -- the authorized pg_net dispatch or its audit entry.
 execute replace(f,anchor,$extra$
  begin
   perform private.eli_dispatch_recovery_selection();
  exception when others then raise warning 'Recovery dispatch failed (%)',sqlstate;
  end;
$extra$||anchor);
end $attach$;
