-- Definiciones vigentes en EDDELI antes de corregir los informes de citas.

CREATE OR REPLACE FUNCTION private.eli_dispatch_daily_report()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  owner_id_value uuid := private.eli_owner_id();
  local_now timestamp := now() at time zone 'America/Havana';
  report_day date := local_now::date;
  pref record;
  agenda_today bigint;
  agenda_tomorrow bigint;
  past_without_receipt bigint;
  pending_club bigint;
  pending_enrollments bigint;
  courses_without_modules bigint;
  confirmed_incidents bigint;
  recent_probes bigint;
  active_push_devices bigint;
  priorities text[] := array[]::text[];
  message_body text;
begin
  if owner_id_value is null or not exists (
    select 1 from public.whatseli_contacts where user_id=owner_id_value
  ) then return; end if;
  select report_hour,last_report_day into pref
  from private.eli_daily_report_preferences
  where owner_id=owner_id_value and enabled for update;
  if not found or pref.last_report_day=report_day
      or extract(hour from local_now)<pref.report_hour then return; end if;

  select count(*) filter (where r.fecha=report_day),
         count(*) filter (where r.fecha=report_day+1),
         count(*) filter (where r.fecha=report_day and r.hora<local_now::time
            and not exists (select 1 from public.whatseli_service_receipts s
                            where s.reservation_id=r.id))
  into agenda_today, agenda_tomorrow, past_without_receipt
  from public.estudio_reservas r where r.fecha between report_day and report_day+1;
  select count(*) into pending_club from private.whatseli_club_requests where imported_at is null;
  select count(*) into pending_enrollments from public.enrollments where status='pending';
  select count(*) into courses_without_modules from public.courses c
  where c.published and not exists (
    select 1 from public.academy_modules m where m.course_id=c.id and m.published
  );
  select count(*) filter (where healthy is false and consecutive_failures>=2), count(*)
  into confirmed_incidents, recent_probes from private.eli_control_probe
  where checked_at>=now()-interval '40 minutes';
  select count(*) into active_push_devices from private.whatseli_push_devices d
  where d.user_id=owner_id_value and d.updated_at>now()-interval '90 days'
    and private.whatseli_push_session_active(d.user_id,d.session_id);

  if past_without_receipt>0 then
    priorities:=array_append(priorities,'Revisa el estado de las citas con hora pasada y confirma si procede registrar su cobro.');
  end if;
  if pending_club>0 then
    priorities:=array_append(priorities,'Revisa las solicitudes del Club pendientes de importar a la agenda.');
  end if;
  if pending_enrollments>0 or courses_without_modules>0 then
    priorities:=array_append(priorities,'Abre el diagnóstico de Academia para revisar las matrículas y la publicación de módulos.');
  end if;
  if confirmed_incidents>0 or recent_probes=0 then
    priorities:=array_append(priorities,'Consulta el Centro de Control para revisar las comprobaciones técnicas.');
  end if;
  if active_push_devices=0 then
    priorities:=array_append(priorities,'Para recibir alertas con WhatsEli cerrada, vincula las notificaciones de tu dispositivo desde Perfil.');
  end if;

  message_body:=format(E'Dairovis, revisé EDDELI. Informe del %s (hora de Cuba).\n\nAgenda: %s citas hoy y %s mañana. Citas de hoy con hora pasada y sin cobro registrado: %s.\nClub: %s solicitudes pendientes de importar.\nAcademia: %s matrículas pendientes y %s cursos publicados sin módulos publicados.\nOperación: %s.\nWhatsEli: %s dispositivos de tu cuenta aptos para recibir avisos.',report_day,
    agenda_today,agenda_tomorrow,past_without_receipt,pending_club,pending_enrollments,courses_without_modules,
    case when recent_probes=0 then 'sin mediciones recientes de servicios'
         else format('%s incidencias confirmadas en %s comprobaciones recientes',confirmed_incidents,recent_probes) end,
    active_push_devices);
  if cardinality(priorities)>0 then
    message_body:=message_body||E'\n\nQué revisar\n• '||array_to_string(priorities,E'\n• ');
  else
    message_body:=message_body||E'\n\nLa revisión no encontró pendientes en estos controles.';
  end if;
  insert into public.whatseli_messages(user_id,request_id,sender,body)
  values(owner_id_value,md5('eli-admin-daily-report:'||owner_id_value::text||':'||report_day::text)::uuid,'eli',message_body)
  on conflict (user_id,request_id,sender) do nothing;
  update private.eli_daily_report_preferences set last_report_day=report_day where owner_id=owner_id_value;
end;
$function$;

CREATE OR REPLACE FUNCTION private.whatseli_run_agenda_checkin(p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c record; local_now timestamp := p_now at time zone 'America/Havana';
 slot_at timestamp := date_trunc('hour',local_now); hour_now integer := extract(hour from local_now);
 next_count integer; future_count integer; request_key uuid; sent_count integer:=0;
begin
 for c in select cfg.* from private.whatseli_agenda_checkin_config cfg
 join private.whatseli_staff_reminders staff using(user_id)
 join auth.users u on u.id=cfg.user_id
 join public.whatseli_contacts contact on contact.user_id=cfg.user_id
 where cfg.enabled and staff.enabled and u.email_confirmed_at is not null
 for update of cfg skip locked
 loop
  update private.whatseli_agenda_checkin_log set expired_at=p_now
   where user_id=c.user_id and reply_message_id is null and expired_at is null
   and slot <= local_now-make_interval(hours=>c.cadence_hours);
  if extract(isodow from local_now)::integer <> all(c.workdays)
    or hour_now not between c.first_hour and c.last_hour
    or mod(hour_now-c.first_hour,c.cadence_hours)<>0 then continue; end if;
  if exists(select 1 from private.whatseli_agenda_checkin_log log
    where log.user_id=c.user_id and log.slot=slot_at) then continue; end if;
  select count(*) filter(where fecha=local_now::date and hora>=local_now::time),
         count(*) filter(where fecha>local_now::date)
   into next_count,future_count from public.estudio_reservas
   where fecha between local_now::date and local_now::date+3;
  request_key:=gen_random_uuid();
  insert into private.whatseli_agenda_checkin_log(user_id,slot,request_id) values(c.user_id,slot_at,request_key);
  insert into public.whatseli_messages(user_id,request_id,sender,body) values
   (c.user_id,request_key,'eli',format('Revisé la agenda del salón. Hay %s registros para lo que queda de hoy y %s para los próximos tres días. ¿Tienes alguna cita por registrar, confirmar, modificar o cancelar para las próximas horas o días? ¿Hay alguna incidencia que debamos revisar? Si no hay novedades, dime que no hay citas pendientes.',next_count,future_count));
  sent_count:=sent_count+1;
 end loop;
 return sent_count;
end;$function$;
