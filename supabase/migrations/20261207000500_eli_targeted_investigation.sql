alter table private.eli_admin_memory add column diagnostic_plan text check(diagnostic_plan in ('delivery','agenda','access'));

create function public.eli_queue_investigation(p_id uuid,p_plan text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 if p_plan is null or p_plan not in ('delivery','agenda','access') then raise invalid_parameter_value; end if;
 insert into private.eli_admin_memory(owner_id,request_id,note,kind,diagnostic_state,diagnostic_plan)
 values(auth.uid(),p_id,case p_plan when 'delivery' then 'Investigar retrasos de mensajería y notificaciones' when 'agenda' then 'Investigar agenda y seguimiento operativo' else 'Investigar estado de cuentas y perfiles' end,'task','queued',p_plan)
 on conflict do nothing;
 return exists(select 1 from private.eli_admin_memory where owner_id=auth.uid() and request_id=p_id and diagnostic_plan=p_plan);
end $$;
revoke all on function public.eli_queue_investigation(uuid,text) from public,anon,authenticated;
grant execute on function public.eli_queue_investigation(uuid,text) to authenticated;

create function private.eli_investigate_plan(p_plan text) returns jsonb
language plpgsql stable set search_path='' as $$
declare report jsonb; limits text;
begin
 case p_plan
 when 'delivery' then
  report:=jsonb_build_object(
   'Directos recientes sin acuse tras 15 min',(select count(*) from public.whatseli_direct_messages where created_at between now()-interval '24 hours' and now()-interval '15 minutes' and delivered_at is null and revoked_at is null),
   'Dispositivos push pendientes y ya elegibles',(select count(*) from private.whatseli_push_devices where pending>0 and coalesce(next_attempt,now())<=now() and updated_at>now()-interval '90 days'),
   'Dispositivos push en espera programada',(select count(*) from private.whatseli_push_devices where pending>0 and next_attempt>now() and updated_at>now()-interval '90 days'),
   'Dispositivos push con fallos registrados',(select count(*) from private.whatseli_push_devices where failures>0 and updated_at>now()-interval '90 days'),
   'Correos de cita en revisión',(select count(*) from private.whatseli_email_dispatch where status='review'));
  limits:='Un mensaje sin acuse no demuestra que haya fallado. next_attempt distingue espera programada de trabajo elegible. No se registra aquí la respuesta exacta del proveedor.';
 when 'agenda' then
  report:=jsonb_build_object(
   'Solicitudes Club sin importar',(select count(*) from private.whatseli_club_requests where imported_at is null),
   'Citas registradas hoy en Cuba',(select count(*) from public.estudio_reservas where fecha=(now() at time zone 'America/Havana')::date),
   'Consultas a Elianne vencidas en 24 h',(select count(*) from private.whatseli_agenda_checkin_log l join auth.users u on u.id=l.user_id where lower(u.email)='eliannealmenares9@gmail.com' and slot>=now()-interval '24 hours' and expired_at is not null and reply_message_id is null),
   'Consultas a Elianne contestadas en 24 h',(select count(*) from private.whatseli_agenda_checkin_log l join auth.users u on u.id=l.user_id where lower(u.email)='eliannealmenares9@gmail.com' and slot>=now()-interval '24 hours' and reply_message_id is not null));
  limits:='Una solicitud sin importar no es una cita confirmada. Una consulta vencida acredita falta de respuesta registrada, sin explicar el motivo.';
 when 'access' then
  report:=jsonb_build_object(
   'Altas sin confirmar en 24 h',(select count(*) from auth.users where created_at>=now()-interval '24 hours' and email_confirmed_at is null),
   'Perfiles EDDELI pendientes de aprobación',(select count(*) from public.profiles where approval_status='pending'),
   'Contactos WhatsEli sin ficha de detalles',(select count(*) from public.whatseli_contacts c where not exists(select 1 from public.whatseli_profile_details d where d.user_id=c.user_id)),
   'Eventos de auditoría de autenticación en 24 h',(select count(*) from auth.audit_log_entries where created_at>=now()-interval '24 hours'));
  limits:='Estos estados permiten distinguir confirmación, aprobación y presencia de ficha. Los intentos fallidos y sus causas requieren registros de Auth que esta consulta no expone.';
 else raise invalid_parameter_value;
 end case;
 return jsonb_build_object('consultado',now(),'tipo',p_plan,'pasos',jsonb_build_array('Consultar registros autorizados','Agrupar estados','Registrar evidencia y límites'), 'resultados',report,'impedimentos',limits);
end $$;
revoke all on function private.eli_investigate_plan(text) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION private.eli_run_diagnostic_tasks()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare task record; evidence jsonb;
begin
 for task in select owner_id,request_id,diagnostic_plan from private.eli_admin_memory
 where diagnostic_state='queued' and archived_at is null and completed_at is null
 order by created_at limit 4 for update skip locked loop
  begin
   if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=task.owner_id and lower(u.email)='beautyelistudio@gmail.com' and u.email_confirmed_at is not null and p.role='admin' and p.approval_status='approved') then
    raise insufficient_privilege;
   end if;
   evidence:=case when task.diagnostic_plan is null then private.eli_diagnostic_snapshot() else private.eli_investigate_plan(task.diagnostic_plan) end;
   update private.eli_admin_memory set diagnostic_state='verified',diagnostic_evidence=evidence,diagnostic_checked_at=now(),completed_at=now()
   where owner_id=task.owner_id and request_id=task.request_id;
  exception when others then
   update private.eli_admin_memory set diagnostic_state='blocked',diagnostic_evidence=jsonb_build_object('error','No se pudo verificar el diagnóstico','sqlstate',sqlstate),diagnostic_checked_at=now()
   where owner_id=task.owner_id and request_id=task.request_id;
  end;
  if task.diagnostic_plan is not null then
   begin
    insert into public.whatseli_messages(user_id,request_id,sender,body)
    select owner_id,gen_random_uuid(),'eli','Investigación finalizada ('||diagnostic_state||'). Consulta «Estado de mi auditoría». ID '||request_id
    from private.eli_admin_memory where owner_id=task.owner_id and request_id=task.request_id and diagnostic_state in ('verified','blocked')
    and exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=task.owner_id and lower(u.email)='beautyelistudio@gmail.com' and u.email_confirmed_at is not null and p.role='admin' and p.approval_status='approved');
   exception when others then
    raise warning 'No se pudo registrar el aviso de investigación (SQLSTATE %)',sqlstate;
   end;
  end if;
 end loop;
end $function$
;