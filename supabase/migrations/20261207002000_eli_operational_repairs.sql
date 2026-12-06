alter table private.eli_admin_memory add column diagnostic_retries integer not null default 0 check(diagnostic_retries between 0 and 1);

create function public.eli_operational_repair(p_action text,p_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j record; t record; pending bigint; latest text; enabled boolean;
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 if p_action in ('inspect_push','resume_push') then
  perform pg_advisory_xact_lock(60173822);
  select jobid,active into j from cron.job where jobname='whatseli-push-dispatch' and username=current_user;
  if not found then return jsonb_build_object('estado','sin_tarea'); end if;
  select count(*) into pending from private.whatseli_push_devices
   where whatseli_push_devices.pending>0 and updated_at>now()-interval '90 days' and coalesce(next_attempt,now())<=now();
  select status into latest from cron.job_run_details where jobid=j.jobid order by runid desc limit 1;
  if p_action='inspect_push' then
   return jsonb_build_object('estado',case when j.active then 'activa' else 'detenida' end,'elegibles',pending,'ultima',latest);
  end if;
  if j.active then return jsonb_build_object('estado','ya_activa','elegibles',pending,'ultima',latest);end if;
  if pending=0 then return jsonb_build_object('estado','sin_pendientes_elegibles');end if;
  perform cron.alter_job(j.jobid,active=>true);
  select active into enabled from cron.job where jobid=j.jobid;
  if enabled is distinct from true then raise exception 'Activation not verified'; end if;
  insert into private.eli_control_audit(actor,action) values(auth.uid(),'Despacho push: tarea detenida con pendientes elegibles; reactivación verificada, entrega aún por comprobar');
  return jsonb_build_object('estado','reactivada','elegibles',pending,'ultima',latest);
 elsif p_action='retry_diagnostic' then
  select request_id,diagnostic_state,diagnostic_evidence,diagnostic_retries into t
  from private.eli_admin_memory where owner_id=auth.uid() and request_id=p_id and archived_at is null and completed_at is null for update;
  if not found or t.diagnostic_state is distinct from 'blocked' or t.diagnostic_retries<>0
   or coalesce(t.diagnostic_evidence->>'sqlstate','') not in ('40001','40P01','55P03','57014') then
   return jsonb_build_object('estado','no_reintentable');
  end if;
  update private.eli_admin_memory set diagnostic_state='queued',diagnostic_retries=1 where owner_id=auth.uid() and request_id=p_id;
  insert into private.eli_control_audit(actor,action) values(auth.uid(),'Diagnóstico reencolado por fallo transitorio: '||p_id);
  return jsonb_build_object('estado','reencolada');
 end if;
 raise invalid_parameter_value;
end $$;
revoke all on function public.eli_operational_repair(text,uuid) from public,anon,authenticated;
grant execute on function public.eli_operational_repair(text,uuid) to authenticated;