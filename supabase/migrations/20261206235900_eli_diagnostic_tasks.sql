alter table private.eli_admin_memory add column diagnostic_state text check(diagnostic_state in ('queued','verified','blocked'));
alter table private.eli_admin_memory add column diagnostic_evidence jsonb;
alter table private.eli_admin_memory add column diagnostic_checked_at timestamptz;
create function private.eli_diagnostic_snapshot() returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object(
 'consultado',now(),
 'autenticacion',jsonb_build_object('cuentas',(select count(*) from auth.users),'confirmadas',(select count(*) from auth.users where email_confirmed_at is not null),'eventos_auditoria_24h',(select count(*) from auth.audit_log_entries where created_at>=now()-interval '24 hours')),
 'perfiles',jsonb_build_object('academia',(select count(*) from public.profiles),'whatseli',(select count(*) from public.whatseli_profile_details)),
 'operacion',(select metrics from private.eli_control_state where singleton),
 'medicion_operacion',(select measured_at from private.eli_control_state where singleton),
 'servicios',(select jsonb_agg(jsonb_build_object('nombre',name,'medido',checked_at,'http',http_status,'estado',case
   when checked_at is null or checked_at<now()-interval '40 minutes' then 'informacion_insuficiente'
   when name='Club ELI · API' and http_status=401 then 'normal_prueba_sin_credenciales'
   when healthy is false and consecutive_failures>=2 then 'fallo_de_sonda_confirmado'
   when healthy is false then 'posible_problema'
   when healthy is true then 'normal_en_sonda' else 'informacion_insuficiente' end) order by name) from private.eli_control_probe),
 'automatizaciones',(select jsonb_agg(jsonb_build_object('nombre',j.jobname,'activa',j.active,'ultima_ejecucion',r.start_time,'resultado',r.status) order by j.jobname)
 from cron.job j left join lateral(select start_time,status from cron.job_run_details d where d.jobid=j.jobid order by runid desc limit 1) r on true
 where j.jobname in ('eli-control-monitor','whatseli-staff-reminders','whatseli-push-dispatch','whatseli-agenda-checkin','eli-diagnostic-tasks')),
 'limites','La cuota de Groq y el uso de recursos de Supabase requieren medición del proveedor; este informe no los mide.',
 'cobertura','La auditoría contabiliza eventos, no errores de acceso. La sonda del Club no verifica tarjetas, sellos, premios ni el acceso autenticado. Una respuesta HTTP no valida todas las funciones internas.'
 );
$$;
revoke all on function private.eli_diagnostic_snapshot() from public,anon,authenticated;
create function public.eli_diagnostic_task(p_action text,p_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 if p_action='read' then return private.eli_diagnostic_snapshot(); end if;
 if p_action='queue' then
  insert into private.eli_admin_memory(owner_id,request_id,note,kind,diagnostic_state)
  values(auth.uid(),p_id,'Auditar EDDELI: recoger estado y verificar cobertura','task','queued')
  on conflict do nothing;
 end if;
 if p_action in ('queue','status') then
  return (select jsonb_build_object('id',request_id,'estado',diagnostic_state,'comprobado',diagnostic_checked_at,'evidencia',diagnostic_evidence)
   from private.eli_admin_memory where owner_id=auth.uid() and archived_at is null and diagnostic_state is not null
   and (p_id is null or request_id=p_id) order by created_at desc,request_id limit 1);
 end if;
 raise invalid_parameter_value;
end $$;
revoke all on function public.eli_diagnostic_task(text,uuid) from public,anon,authenticated;
grant execute on function public.eli_diagnostic_task(text,uuid) to authenticated;
create function private.eli_run_diagnostic_tasks() returns void language plpgsql set search_path='' as $$
declare task record; evidence jsonb;
begin
 for task in select owner_id,request_id from private.eli_admin_memory
 where diagnostic_state='queued' and archived_at is null and completed_at is null
 order by created_at limit 4 for update skip locked loop
  begin
   if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=task.owner_id and lower(u.email)='beautyelistudio@gmail.com' and u.email_confirmed_at is not null and p.role='admin' and p.approval_status='approved') then
    raise insufficient_privilege;
   end if;
   evidence:=private.eli_diagnostic_snapshot();
   update private.eli_admin_memory set diagnostic_state='verified',diagnostic_evidence=evidence,diagnostic_checked_at=now(),completed_at=now()
   where owner_id=task.owner_id and request_id=task.request_id;
  exception when others then
   update private.eli_admin_memory set diagnostic_state='blocked',diagnostic_evidence=jsonb_build_object('error','No se pudo verificar el diagnóstico','sqlstate',sqlstate),diagnostic_checked_at=now()
   where owner_id=task.owner_id and request_id=task.request_id;
  end;
 end loop;
end $$;
revoke all on function private.eli_run_diagnostic_tasks() from public,anon,authenticated;
select cron.schedule('eli-diagnostic-tasks','*/5 * * * *','select private.eli_run_diagnostic_tasks()');