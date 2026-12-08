\set ON_ERROR_STOP on
do $$
begin
 if not exists(select from cron.job j join cron.job_run_details d on d.jobid=j.jobid
    where j.jobname='eli-diagnostic-tasks' and d.status='succeeded' and j.command='select private.eli_run_diagnostic_tasks()')
    then raise exception 'La tarea pg_cron no ejecutó la rutina operativa'; end if;
 if not exists(select from private.eli_admin_memory where request_id='00000000-0000-4000-8000-000000000011'
    and diagnostic_state='verified' and diagnostic_retries=1 and diagnostic_evidence->>'probe_verified'='true')
    then raise exception 'El diagnóstico autorizado no quedó verificado'; end if;
 if exists(select from (values
   ('00000000-0000-4000-8000-000000000012'::uuid,'sin_autorizacion'),
   ('00000000-0000-4000-8000-000000000013'::uuid,'autorizacion_caducada'),
   ('00000000-0000-4000-8000-000000000014'::uuid,'autorizacion_incompatible'),
   ('00000000-0000-4000-8000-000000000015'::uuid,'autorizacion_revocada')
 ) r(id,reason)
 where not exists(select from private.eli_admin_memory m join private.eli_control_audit a
   on a.actor=m.owner_id and a.request_id=m.request_id
   where m.request_id=r.id and m.diagnostic_state='blocked' and m.diagnostic_retries=0
    and m.diagnostic_evidence->>'sqlstate'='40001' and a.action='ELI37 decisión:'||r.reason))
 then raise exception 'Un rechazo no quedó verificado'; end if;
 if (select count(*) from private.eli_control_audit where action like 'ELI37 selección verificada:%')<>1
  or (select count(*) from private.eli_control_audit where action like 'ELI37 selección solicitada:%')<>5
  or (select count(*) from public.whatseli_messages where user_id=private.eli_owner_id() and sender='eli')<>5
  or exists(select from public.whatseli_messages where user_id<>private.eli_owner_id()) then
  raise exception 'Auditoría, duplicación o destinatario inesperado';
 end if;
 if has_function_privilege('authenticated','public.eli_recovery_exchange(text,uuid,uuid,bigint,text,uuid)','execute')
 or has_function_privilege('anon','public.eli_recovery_exchange(text,uuid,uuid,bigint,text,uuid)','execute') then
  raise exception 'Permiso público inesperado';
 end if;
end $$;
select request_id,action from private.eli_control_audit where action like 'ELI37 decisión:%' order by request_id;
select request_id,diagnostic_state,diagnostic_retries from private.eli_admin_memory
where request_id between '00000000-0000-4000-8000-000000000011'::uuid and '00000000-0000-4000-8000-000000000015'::uuid
order by request_id;
select 'PASS origen pg_cron, auditoría única y cinco avisos privados' as evidencia;
