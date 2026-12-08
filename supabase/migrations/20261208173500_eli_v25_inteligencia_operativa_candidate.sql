-- Requires the private WhatsEli notification migration 20261208170624.
CREATE OR REPLACE FUNCTION private.eli_investigate_plan(p_plan text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare report jsonb; limits text;
begin
 case p_plan
 when 'delivery' then
  report:=jsonb_build_object(
   'Directos recientes sin acuse tras 15 min',(select count(*) from public.whatseli_direct_messages where created_at between now()-interval '24 hours' and now()-interval '15 minutes' and delivered_at is null and revoked_at is null),
   'Dispositivos push pendientes y ya elegibles',(select count(*) from private.whatseli_push_devices d where d.pending>d.delivered and d.next_attempt<=now() and d.updated_at>now()-interval '90 days' and private.whatseli_push_session_active(d.user_id,d.session_id)),
   'Dispositivos push en espera programada',(select count(*) from private.whatseli_push_devices d where d.pending>d.delivered and d.next_attempt>now() and d.updated_at>now()-interval '90 days' and private.whatseli_push_session_active(d.user_id,d.session_id)),
   'Dispositivos con pendientes vinculados a sesión inactiva',(select count(*) from private.whatseli_push_devices d where d.pending>d.delivered and d.updated_at>now()-interval '90 days' and not private.whatseli_push_session_active(d.user_id,d.session_id)),
   'Dispositivos activos con pendientes sin programación',(select count(*) from private.whatseli_push_devices d where d.pending>d.delivered and d.next_attempt is null and d.updated_at>now()-interval '90 days' and private.whatseli_push_session_active(d.user_id,d.session_id)),
   'Señales históricas archivadas de sesiones anteriores',(select coalesce(sum(pending-delivered),0) from private.eli_retired_push_subscriptions),
   'Dispositivos push con fallos registrados',(select count(*) from private.whatseli_push_devices where failures>0 and updated_at>now()-interval '90 days'),
   'Correos de cita en revisión',(select count(*) from private.whatseli_email_dispatch where status='review'));
  limits:='La reparación auditada archivó la cola de la sesión anterior después de que el proveedor aceptara un envío a la nueva vinculación. Si vuelve a ocurrir, verifica primero la sesión y la vinculación del dispositivo. No reinicies el despacho por señales históricas o de sesiones inactivas. La recepción visual y el sonido requieren confirmación del dispositivo.';
 when 'agenda' then
  report:=jsonb_build_object(
   'Solicitudes Club sin importar',(select count(*) from private.whatseli_club_requests where imported_at is null),
   'Solicitudes Club vencidas sin importar',(select count(*) from private.whatseli_club_requests where imported_at is null
     and requested_date < (now() at time zone 'America/Havana')::date),
   'Citas registradas hoy en Cuba',(select count(*) from public.estudio_reservas where fecha=(now() at time zone 'America/Havana')::date),
   'Consultas a Elianne vencidas en 24 h',(select count(*) from private.whatseli_agenda_checkin_log l join auth.users u on u.id=l.user_id where lower(u.email)='eliannealmenares9@gmail.com' and slot>=now()-interval '24 hours' and expired_at is not null and reply_message_id is null),
   'Consultas a Elianne contestadas en 24 h',(select count(*) from private.whatseli_agenda_checkin_log l join auth.users u on u.id=l.user_id where lower(u.email)='eliannealmenares9@gmail.com' and slot>=now()-interval '24 hours' and reply_message_id is not null));
  limits:='Una solicitud sin importar no es una cita confirmada. Una consulta vencida acredita falta de respuesta registrada, sin explicar el motivo.';
 when 'access' then
  report:=jsonb_build_object(
   'Altas sin confirmar en 24 h',(select count(*) from auth.users where created_at>=now()-interval '24 hours' and email_confirmed_at is null),
   'Perfiles EDDELI pendientes de aprobación',(select count(*) from public.profiles where approval_status='pending'),
   'Cuentas confirmadas sin perfil de EDDELI ni WhatsEli tras 24 h',(select count(*) from auth.users u
     where u.email_confirmed_at < now()-interval '24 hours'
       and not exists(select 1 from public.profiles p where p.id=u.id)
       and not exists(select 1 from public.whatseli_contacts c where c.user_id=u.id)),
   'Contactos WhatsEli sin ficha de detalles',(select count(*) from public.whatseli_contacts c where not exists(select 1 from public.whatseli_profile_details d where d.user_id=c.user_id)),
   'Eventos de auditoría de autenticación en 24 h',(select count(*) from auth.audit_log_entries where created_at>=now()-interval '24 hours'));
  limits:='Estos estados permiten distinguir confirmación, aprobación y presencia de ficha. Los intentos fallidos y sus causas requieren registros de Auth que esta consulta no expone.';
 when 'academy' then
  report:=jsonb_build_object('Cursos publicados sin módulos publicados',(select count(*) from public.courses c
    where c.published and not exists(select 1 from public.academy_modules m where m.course_id=c.id and m.published)),
    'Matrículas pendientes de aprobación',(select count(*) from public.enrollments where status='pending'));
  limits:='La publicación y la aprobación son estados registrados. La experiencia de una alumna concreta exige comprobar su cuenta autorizada.';
 else raise invalid_parameter_value;
 end case;
 return jsonb_build_object('consultado',now(),'tipo',p_plan,'pasos',jsonb_build_array('Consultar registros autorizados','Agrupar estados','Registrar evidencia y límites'), 'resultados',report,'impedimentos',limits);
end $function$;

create or replace function private.eli_guard_memory_content()
returns trigger language plpgsql set search_path = '' as $$
declare memory_text text;
begin
  if tg_table_name = 'eli_admin_memory' then memory_text := new.note;
  else memory_text := new.body; end if;
  if memory_text ~* $pattern$(gsk_[a-z0-9_-]{12,}|sb_secret_[a-z0-9_-]{12,}|sk-[a-z0-9_-]{16,}|-----BEGIN [^-]+PRIVATE KEY-----|eyJ[a-z0-9_-]{10,}[.][a-z0-9_-]{10,}[.][a-z0-9_-]{8,}|(contrase[nñ]a|password|credencial|clave secreta|api[_ -]?key|token de acceso)[[:space:]]*(:|=| es )[[:space:]]*[^[:space:]]+)$pattern$ then
    raise exception 'La memoria no admite credenciales' using errcode='22023';
  end if;
  return new;
end $$;
revoke all on function private.eli_guard_memory_content() from public, anon, authenticated;
create trigger eli_guard_admin_memory before insert or update of note on private.eli_admin_memory
for each row execute function private.eli_guard_memory_content();
create trigger eli_guard_representative_memory before insert or update of body on private.whatseli_representative_memory
for each row execute function private.eli_guard_memory_content();
create trigger eli_guard_client_memory before insert or update of body on private.eli_client_memory
for each row execute function private.eli_guard_memory_content();

CREATE OR REPLACE FUNCTION private.eli_check_private_notices()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  owner uuid := private.eli_owner_id();
  local_now timestamp := now() at time zone 'America/Havana';
  item record;
  previous bigint;
  retired_signals bigint;
begin
  if owner is null or not exists(select 1 from public.whatseli_contacts where user_id=owner)
     or not pg_try_advisory_xact_lock(60173839) then return; end if;

  for item in
    select r.id,r.fecha,r.hora,r.servicio
    from public.estudio_reservas r
    where r.fecha between local_now::date and (local_now + interval '2 hours')::date
      and (r.fecha+r.hora) > local_now and (r.fecha+r.hora) <= local_now+interval '2 hours'
  loop
    perform private.eli_send_private_notice(
      format('booking-soon:%s:%s:%s',item.id,item.fecha,item.hora),
      format('Cita próxima. %s · %s (hora de Cuba) · %s. Referencia %s.',
        item.fecha,to_char(item.hora,'HH24:MI'),item.servicio,left(item.id::text,8))
    );
  end loop;

  for item in
    select 'club-unimported' category,count(*) affected,
      'Club de Fans. Hay %s solicitudes con fecha vencida que siguen pendientes de importar a la agenda.' message
    from private.whatseli_club_requests where imported_at is null and requested_date < local_now::date
    union all
    select 'academy-empty',count(*),
      'Academia. Hay %s cursos publicados sin módulos publicados.'
    from public.courses c where c.published and not exists (
      select 1 from public.academy_modules m where m.course_id=c.id and m.published)
    union all
    select 'academy-enrollments',count(*),
      'Academia. Hay %s matrículas pendientes desde hace más de 24 horas.'
    from public.enrollments where status='pending' and enrolled_at < now()-interval '24 hours'
    union all
    select 'access-profile-missing',count(*),
      'Acceso. Hay %s cuentas confirmadas sin perfil de EDDELI ni perfil de WhatsEli tras 24 horas.'
    from auth.users u where u.email_confirmed_at < now()-interval '24 hours'
      and not exists(select 1 from public.profiles p where p.id=u.id)
      and not exists(select 1 from public.whatseli_contacts c where c.user_id=u.id)
    union all
    select 'push-repeated-failure',count(*),
      'WhatsEli. Hay %s dispositivos de tu cuenta con avisos pendientes y fallos repetidos de envío.'
    from private.whatseli_push_devices d where d.user_id=owner and d.failures>=2 and d.pending>d.delivered
      and d.updated_at>now()-interval '90 days' and private.whatseli_push_session_active(d.user_id,d.session_id)
    union all
    select 'operations-pending',count(*),
      'Tareas pendientes. Hay %s tareas de ELI sin completar desde hace más de 24 horas.'
    from private.eli_operation_task where owner_id=owner and state not in ('complete','failed')
      and updated_at < now()-interval '24 hours'
  loop
    select c.affected into previous from private.eli_private_notice_checks c
    where c.owner_id=owner and c.category=item.category;
    -- The diagnostic executor sends a single final report for checks that open an investigation.
    if item.affected > coalesce(previous,0) and item.category not in
       ('club-unimported','academy-empty','access-profile-missing','push-repeated-failure') then
      perform private.eli_send_private_notice(
        format('check:%s:%s:%s',item.category,local_now::date,item.affected),
        format(item.message,item.affected)
      );
    end if;
    insert into private.eli_private_notice_checks(owner_id,category,affected)
    values(owner,item.category,item.affected)
    on conflict (owner_id,category) do update set affected=excluded.affected
    where eli_private_notice_checks.affected is distinct from excluded.affected;
  end loop;

  if exists (
    select 1 from private.whatseli_push_devices d where d.user_id=owner and d.delivered>0
      and d.p256dh is not null and d.auth_secret is not null
      and private.whatseli_push_session_active(d.user_id,d.session_id)
  ) then
    -- Copy the old subscription before retiring it from the dispatch table.
    with saved as (
      insert into private.eli_retired_push_subscriptions
        (endpoint,user_id,session_id,updated_at,pending,delivered,next_attempt,failures,last_sent,p256dh,auth_secret)
      select endpoint,user_id,session_id,updated_at,pending,delivered,next_attempt,failures,last_sent,p256dh,auth_secret
      from private.whatseli_push_devices d
      where d.user_id=owner and d.pending>d.delivered and d.p256dh is null and d.auth_secret is null
        and not private.whatseli_push_session_active(d.user_id,d.session_id)
      for update
      returning endpoint,user_id,session_id
    ), retired as (
      delete from private.whatseli_push_devices d using saved s
      where d.endpoint=s.endpoint and d.user_id=s.user_id and d.session_id=s.session_id
      returning d.pending-d.delivered outstanding
    )
    select sum(outstanding) into retired_signals from retired;
    if retired_signals > 0 then
      perform private.eli_send_private_notice('push-restored:' || pg_current_xact_id(),
        format('Dairovis, el servicio de avisos aceptó un envío a tu dispositivo recién vinculado. Archivé %s señales pendientes de la sesión anterior. Los mensajes siguen en su chat. Esta conversación recibe los avisos privados de ELI sobre citas, incidencias, reparaciones, tareas e informes. Si recibes este aviso con WhatsEli cerrada, confírmame si apareció y sonó.',retired_signals));
    end if;
  end if;
end
$function$;

create or replace function private.eli_queue_private_check_investigation()
returns trigger language plpgsql set search_path = '' as $$
declare plan text; reference uuid; checked_day date := (now() at time zone 'America/Havana')::date;
begin
  if new.owner_id is distinct from private.eli_owner_id() or new.affected=0 then return null; end if;
  if tg_op='UPDATE' and new.affected <= old.affected then return null; end if;
  if tg_op='INSERT' and new.category in ('access-profile-missing','push-repeated-failure') then return null; end if;
  plan := case new.category when 'access-profile-missing' then 'access' when 'push-repeated-failure' then 'delivery'
    when 'club-unimported' then 'agenda' when 'academy-empty' then 'academy' end;
  if plan is null then return null; end if;
  reference := md5('eli-private-check:'||new.owner_id||':'||new.category||':'||checked_day)::uuid;
  insert into private.eli_admin_memory(owner_id,request_id,note,kind,diagnostic_state,diagnostic_plan,incident_service,incident_start)
  values(new.owner_id,reference,'Investigar señal del monitor: '||new.category,'task','queued',
    case when plan='academy' then null else plan end,'Control privado: '||new.category,checked_day::timestamp at time zone 'America/Havana')
  on conflict do nothing;
  return null;
end $$;
revoke all on function private.eli_queue_private_check_investigation() from public, anon, authenticated;
create trigger eli_queue_private_check_investigation after insert or update of affected on private.eli_private_notice_checks
for each row execute function private.eli_queue_private_check_investigation();

create or replace function private.eli_initiative_report(
  p_reference uuid, p_incident text, p_state text, p_evidence jsonb, p_checked_at timestamptz
)
returns text language plpgsql stable set search_path = '' as $$
declare
  metrics jsonb := p_evidence->'resultados';
  checked_probe jsonb;
  details text;
  label text := case p_incident
    when 'Control privado: club-unimported' then 'Club de Fans'
    when 'Control privado: academy-empty' then 'Academia'
    when 'Control privado: access-profile-missing' then 'Acceso'
    when 'Control privado: push-repeated-failure' then 'Avisos de WhatsEli'
    else p_incident end;
begin
  if p_state='blocked' then
    return format('Investigación automática de ELI · %s. No se pudo comprobar el resultado. Referencia %s.',
      label,p_reference);
  end if;
  if jsonb_typeof(metrics)='object' then
    select string_agg(format('%s: %s', item.key, item.value), ' · ' order by item.key) into details
    from (
      select key,value from jsonb_each(metrics) where jsonb_typeof(value)='number' order by key limit 6
    ) item;
  elsif jsonb_typeof(p_evidence->'servicios')='array' then
    select service into checked_probe from jsonb_array_elements(p_evidence->'servicios') service
    where service->>'nombre'=p_incident limit 1;
    if checked_probe is not null then
      details:=format('Resultado de la sonda: %s%s.',replace(checked_probe->>'estado','_',' '),
        case when checked_probe->>'http' is not null then ' · HTTP '||(checked_probe->>'http') else '' end);
    end if;
  end if;
  return format('Investigación automática de ELI · %s. %s Medición: %s UTC. Consulta «Estado de mi investigación %s» para ver la evidencia guardada.',
    label,coalesce(details,'Consulta registrada. El resumen no incluye métricas verificables.'),
    to_char(p_checked_at at time zone 'UTC','YYYY-MM-DD HH24:MI'),p_reference);
end $$;
revoke all on function private.eli_initiative_report(uuid,text,text,jsonb,timestamptz) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION private.eli_run_diagnostic_tasks()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare task record; evidence jsonb;
begin
 for task in select owner_id,request_id,diagnostic_plan,incident_service,diagnostic_retries from private.eli_admin_memory
 where diagnostic_state='queued' and archived_at is null and completed_at is null
 order by created_at limit 4 for update skip locked loop
  begin
   if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=task.owner_id and lower(u.email)='beautyelistudio@gmail.com' and u.email_confirmed_at is not null and p.role='admin' and p.approval_status='approved') then
    raise insufficient_privilege;
   end if;
   evidence:=case
    when task.incident_service='Control privado: academy-empty' then private.eli_investigate_plan('academy')
    when task.diagnostic_plan is null then private.eli_diagnostic_snapshot()
    else private.eli_investigate_plan(task.diagnostic_plan)
   end;
   update private.eli_admin_memory set diagnostic_state='verified',diagnostic_evidence=evidence,diagnostic_checked_at=now(),completed_at=now()
   where owner_id=task.owner_id and request_id=task.request_id;
  exception when others then
   if task.incident_service is not null and task.diagnostic_retries=0 and sqlstate in ('40001','40P01','55P03','57014') then
    update private.eli_admin_memory set diagnostic_retries=1,diagnostic_checked_at=now(),
      diagnostic_evidence=jsonb_build_object('error','Fallo transitorio. Reintento único programado','sqlstate',sqlstate)
    where owner_id=task.owner_id and request_id=task.request_id;
    continue;
   end if;
   update private.eli_admin_memory set diagnostic_state='blocked',diagnostic_evidence=jsonb_build_object('error','No se pudo verificar el diagnóstico','sqlstate',sqlstate),diagnostic_checked_at=now()
   where owner_id=task.owner_id and request_id=task.request_id;
  end;
  if task.diagnostic_plan is not null or task.incident_service is not null then
   begin
    insert into public.whatseli_messages(user_id,request_id,sender,body)
    select owner_id,md5('eli-diagnostic-result:'||owner_id||':'||request_id||
      case when incident_service is null then ':'||diagnostic_state else '' end)::uuid,'eli',
      case when incident_service is not null then
        private.eli_initiative_report(request_id,incident_service,diagnostic_state,diagnostic_evidence,diagnostic_checked_at)
      else 'Investigación finalizada ('||diagnostic_state||'). Consulta «Estado de mi investigación '||request_id||'».'
      end
    from private.eli_admin_memory where owner_id=task.owner_id and request_id=task.request_id and diagnostic_state in ('verified','blocked')
    and exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=task.owner_id and lower(u.email)='beautyelistudio@gmail.com' and u.email_confirmed_at is not null and p.role='admin' and p.approval_status='approved')
    on conflict (user_id,request_id,sender) do nothing;
   exception when others then
    raise warning 'No se pudo registrar el aviso de investigación (SQLSTATE %)',sqlstate;
   end;
  end if;
 end loop;
 begin
  perform private.eli_dispatch_daily_report();
 exception when others then
  raise warning 'No se pudo generar el informe diario (SQLSTATE %)',sqlstate;
 end;
end $function$;
