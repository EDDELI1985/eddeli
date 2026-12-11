
create function private.eli_reservation_notice_body(
  p_code text,p_name text,p_phone text,p_day date,p_time time,p_category text,p_service text,
  p_price numeric,p_discount numeric,p_total numeric
) returns text language sql immutable set search_path='' as $$
  select format(E'🔔 NUEVA RESERVA — ELI BEAUTY STUDIO\n\n🔖 Código de reserva: %s\n👤 Nombre y apellidos: %s\n📱 Teléfono: %s\n📅 Fecha de la cita: %s\n🕐 Hora: %s\n🏷️ Categoría: %s\n💅 Servicio: %s\n💰 Precio original: %s CUP\n💸 Descuento (5 %%): %s CUP\n💳 Total a cobrar: %s CUP',
    p_code,regexp_replace(p_name,'[[:cntrl:]]',' ','g'),regexp_replace(p_phone,'[[:cntrl:]]',' ','g'),
    to_char(p_day,'DD/MM/YYYY'),to_char(p_day+p_time,'HH12:MI AM'),p_category,p_service,
    translate(to_char(p_price,'FM999,999,999,990.00'),',.','.,'),
    translate(to_char(p_discount,'FM999,999,999,990.00'),',.','.,'),
    translate(to_char(p_total,'FM999,999,999,990.00'),',.','.,'));
$$;
revoke all on function private.eli_reservation_notice_body(text,text,text,date,time,text,text,numeric,numeric,numeric) from public,anon,authenticated;

create function private.eli_booking_notice_delivered(p_event text,p_body text)
returns boolean language plpgsql set search_path='' as $$
declare owner uuid:=private.eli_owner_id();
begin
  if owner is null then return false; end if;
  perform private.eli_send_private_notice(p_event,p_body);
  return exists(select 1 from public.whatseli_messages
    where user_id=owner and sender='eli' and request_id=md5('eli-private-notice:'||owner||':'||p_event)::uuid);
end;
$$;
revoke all on function private.eli_booking_notice_delivered(text,text) from public,anon,authenticated;

-- Service-role ingestion verifies a per-reservation signature before routing to the fixed owner.
create function public.eli_receive_club_reservation_notice(p_id uuid,p_body text,p_signature text)
returns boolean language plpgsql security definer set search_path='' as $$
declare secret text;
begin
  if p_id is null or p_body is null or length(p_body) not between 100 and 1500
    or p_body not like E'🔔 NUEVA RESERVA — ELI BEAUTY STUDIO\n%'
    or p_signature is null or p_signature !~ '^[0-9a-f]{64}$' then
    raise invalid_parameter_value;
  end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name='eli_reservation_notice_signing';
  if secret is null or extensions.digest(p_signature,'sha256') <>
      extensions.digest(encode(extensions.hmac(p_id::text||E'\n'||p_body,secret,'sha256'),'hex'),'sha256') then
    raise insufficient_privilege;
  end if;
  return private.eli_booking_notice_delivered('new-booking:'||p_id,p_body);
end;
$$;
revoke all on function public.eli_receive_club_reservation_notice(uuid,text,text) from public,anon,authenticated;
grant execute on function public.eli_receive_club_reservation_notice(uuid,text,text) to service_role;

create table private.eli_studio_booking_notice_outbox (
  booking_id uuid primary key references public.estudio_reservas(id) on delete cascade,
  next_attempt timestamptz not null default now()
);
alter table private.eli_studio_booking_notice_outbox enable row level security;
revoke all on table private.eli_studio_booking_notice_outbox from public,anon,authenticated;

create function private.eli_deliver_studio_booking_notice(p_id uuid)
returns void language plpgsql set search_path='' as $$
declare booking public.estudio_reservas%rowtype;
begin
  select r.* into booking from public.estudio_reservas r where r.id=p_id;
  if not found then return; end if;
  if private.eli_booking_notice_delivered('new-booking:'||booking.id,
    private.eli_reservation_notice_body(booking.id::text,booking.nombre,booking.telefono,booking.fecha,
      booking.hora,booking.categoria,booking.servicio,booking.precio,booking.descuento,booking.total)) then
    delete from private.eli_studio_booking_notice_outbox where booking_id=p_id;
  else
    update private.eli_studio_booking_notice_outbox set next_attempt=now()+interval '1 minute' where booking_id=p_id;
  end if;
exception when others then
  update private.eli_studio_booking_notice_outbox set next_attempt=now()+interval '1 minute' where booking_id=p_id;
  raise warning 'No se pudo entregar el aviso de agenda (SQLSTATE %)',sqlstate;
end;
$$;

create function private.eli_queue_studio_booking_notice()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  -- Importing a Club reservation links it before this deferred trigger runs.
  if not exists(select 1 from public.estudio_reservas where id=new.id)
    or exists(select 1 from private.whatseli_club_requests where eli_reservation_id=new.id) then return null; end if;
  insert into private.eli_studio_booking_notice_outbox(booking_id) values(new.id) on conflict do nothing;
  perform private.eli_deliver_studio_booking_notice(new.id);
  return null;
end;
$$;

create function private.eli_retry_studio_booking_notices()
returns void language plpgsql set search_path='' as $$
declare booking uuid;
begin
  for booking in select booking_id from private.eli_studio_booking_notice_outbox
    where next_attempt<=now() order by next_attempt,booking_id limit 25 for update skip locked
  loop perform private.eli_deliver_studio_booking_notice(booking); end loop;
end;
$$;
revoke all on function private.eli_deliver_studio_booking_notice(uuid),private.eli_queue_studio_booking_notice(),private.eli_retry_studio_booking_notices() from public,anon,authenticated;

create constraint trigger eli_queue_studio_booking_notice
after insert on public.estudio_reservas deferrable initially deferred for each row
execute function private.eli_queue_studio_booking_notice();

select cron.schedule('eli-studio-booking-notices','* * * * *','select private.eli_retry_studio_booking_notices();');

CREATE OR REPLACE FUNCTION private.eli_notice_reservation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  booking public.estudio_reservas;
  event_label text;
begin
  if tg_op = 'INSERT' then return null; end if;
  if tg_op = 'UPDATE' and row(new.fecha,new.hora,new.servicio) is not distinct from row(old.fecha,old.hora,old.servicio) then
    return new;
  end if;
  if tg_op = 'DELETE' then booking := old; else booking := new; end if;
  event_label := case tg_op when 'INSERT' then 'Nueva cita' when 'UPDATE' then 'Cita modificada' else 'Cita cancelada' end;
  perform private.eli_send_private_notice(
    format('booking:%s:%s:%s:%s:%s', tg_op, booking.id, pg_current_xact_id(), booking.fecha, booking.hora),
    format('%s en la agenda. %s · %s (hora de Cuba) · %s. Referencia %s.',
      event_label, booking.fecha, to_char(booking.hora,'HH24:MI'), booking.servicio, left(booking.id::text,8))
  );
  return null;
end
$function$;

CREATE OR REPLACE FUNCTION private.eli_send_daily_booking_report(p_corrected boolean)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  owner_id_value uuid := private.eli_owner_id();
  local_now timestamp := now() at time zone 'America/Havana';
  report_day date := local_now::date;
  pref record;
  message_key uuid;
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
  if not found or (not p_corrected and (pref.last_report_day=report_day
      or extract(hour from local_now)<pref.report_hour)) then return; end if;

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

  if pending_enrollments>0 or courses_without_modules>0 then
    priorities:=array_append(priorities,'Abre el diagnóstico de Academia para revisar las matrículas y la publicación de módulos.');
  end if;
  if confirmed_incidents>0 or recent_probes=0 then
    priorities:=array_append(priorities,'Consulta el Centro de Control para revisar las comprobaciones técnicas.');
  end if;
  if active_push_devices=0 then
    priorities:=array_append(priorities,'Para recibir alertas con WhatsEli cerrada, vincula las notificaciones de tu dispositivo desde Perfil.');
  end if;

  message_body:=format(E'Dairovis, %s del %s (hora de Cuba).\n\nAcademia: %s matrículas pendientes y %s cursos publicados sin módulos publicados.\nOperación: %s.\nWhatsEli: %s dispositivos de tu cuenta aptos para recibir avisos.',
    case when p_corrected then 'informe corregido' else 'informe diario' end,
    report_day,pending_enrollments,courses_without_modules,
    case when recent_probes=0 then 'sin mediciones recientes de servicios'
         else format('%s incidencias confirmadas en %s comprobaciones recientes',confirmed_incidents,recent_probes) end,
    active_push_devices);
  if cardinality(priorities)>0 then
    message_body:=message_body||E'\n\nQué revisar\n• '||array_to_string(priorities,E'\n• ');
  else
    message_body:=message_body||E'\n\nLa revisión no encontró pendientes en estos controles.';
  end if;
  message_key := md5(
    case when p_corrected then 'eli-admin-daily-report-corrected:'
         else 'eli-admin-daily-report:' end ||owner_id_value::text||':'||report_day::text
  )::uuid;
  insert into public.whatseli_messages(user_id,request_id,sender,body)
  values(owner_id_value,message_key,'eli',message_body)
  on conflict (user_id,request_id,sender) do nothing;
  if not p_corrected then
    update private.eli_daily_report_preferences set last_report_day=report_day where owner_id=owner_id_value;
  end if;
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
 request_key uuid; sent_count integer:=0;
begin
 for c in select cfg.* from private.whatseli_agenda_checkin_config cfg
 join private.whatseli_staff_reminders staff using(user_id)
 join auth.users u on u.id=cfg.user_id
 join public.whatseli_contacts contact on contact.user_id=cfg.user_id
 where cfg.enabled and staff.enabled and u.email_confirmed_at is not null
   and cfg.user_id=private.eli_owner_id()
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
  request_key:=gen_random_uuid();
  insert into private.whatseli_agenda_checkin_log(user_id,slot,request_id) values(c.user_id,slot_at,request_key);
  insert into public.whatseli_messages(user_id,request_id,sender,body) values
   (c.user_id,request_key,'eli','¿Tienes alguna cita por registrar, confirmar, modificar o cancelar?');
  sent_count:=sent_count+1;
 end loop;
 return sent_count;
end;$function$;

-- Only the signed-in account can verify its current browser subscription.
create function public.whatseli_push_bound(p_endpoint text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from private.whatseli_push_devices d
    where d.endpoint=p_endpoint and d.user_id=auth.uid()
      and d.session_id::text=auth.jwt()->>'session_id'
      and d.updated_at>now()-interval '89 days'
      and d.p256dh is not null and d.auth_secret is not null
      and private.whatseli_push_session_active(d.user_id,d.session_id)
  );
$$;
revoke all on function public.whatseli_push_bound(text) from public,anon,authenticated;
grant execute on function public.whatseli_push_bound(text) to authenticated;
