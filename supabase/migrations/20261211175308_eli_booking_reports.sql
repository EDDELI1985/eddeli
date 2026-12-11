-- Keep the HTTP client in an unexposed schema without client role access.
create schema eli_booking_http;
revoke all on schema eli_booking_http from public, anon, authenticated;
create extension http with schema eli_booking_http;

create function private.eli_booking_summary(p_from date, p_to date, p_now timestamp)
returns jsonb language plpgsql set search_path = '' as $$
declare
  bridge_key text;
  gateway_key text;
  response eli_booking_http.http_response;
  snapshot jsonb;
  result jsonb;
begin
  if p_from is null or p_to is null or p_to - p_from not between 0 and 3 then
    raise invalid_parameter_value;
  end if;
  select decrypted_secret into strict bridge_key from vault.decrypted_secrets
    where name='eli_booking_report_bridge';
  select decrypted_secret into strict gateway_key from vault.decrypted_secrets
    where name='eli_booking_report_club_gateway';

  perform set_config('http.curlopt_connecttimeout_ms','2000',true);
  perform set_config('http.curlopt_timeout_ms','5000',true);
  select * into response from eli_booking_http.http((
    'POST',
    'https://zhqgtbbcnycsieqzbpro.supabase.co/functions/v1/eli-club-booking-report',
    array[eli_booking_http.http_header('apikey',gateway_key),
          eli_booking_http.http_header('Authorization','Bearer '||gateway_key),
          eli_booking_http.http_header('x-eli-booking-report',bridge_key)],
    'application/json',
    jsonb_build_object('p_from',p_from,'p_to',p_to)::text
  )::eli_booking_http.http_request);
  if response.status is distinct from 200 then
    raise exception 'La fuente de citas del Club respondió con HTTP %', response.status;
  end if;
  snapshot := response.content::jsonb;
  if (snapshot->>'version') is distinct from '1'
     or (snapshot->>'from') is distinct from p_from::text
     or (snapshot->>'to') is distinct from p_to::text
     or jsonb_typeof(snapshot->'bookings') is distinct from 'array'
     or jsonb_typeof(snapshot->'undated_today') is distinct from 'number' then
    raise exception 'La fuente de citas del Club devolvió una respuesta incompleta';
  end if;

  with remote as materialized (
    select * from jsonb_to_recordset(snapshot->'bookings') as detail(
      id uuid, booking_day date, booking_time time, expected numeric, state text, source text
    )
  ), local_bookings as (
    select r.id,r.fecha as booking_day,r.hora as booking_time,
      r.total as expected,s.amount_cup as paid,
      case when s.reservation_id is not null then 'done' else 'booked' end as state
    from public.estudio_reservas r left join public.whatseli_service_receipts s on r.id=s.reservation_id
    where r.fecha between p_from and p_to
  ), club_bookings as (
    select r.* from remote r where r.source='club'
    union all
    select c.id,c.requested_date,c.requested_time,c.price::numeric*0.95,'requested','club'
    from private.whatseli_club_requests c
    where c.requested_date between p_from and p_to and c.imported_at is null
      and not exists(select 1 from remote r where r.source='club' and r.id=c.id)
      and c.eli_reservation_id is null
  ), linked as (
    select c.*, a.id as local_id
    from club_bookings c
    left join private.whatseli_club_requests bridge on bridge.id=c.id
    left join lateral (
      select l.id from local_bookings l
      where l.id=bridge.eli_reservation_id or l.id=c.id
      order by (l.id=bridge.eli_reservation_id) desc nulls last,(l.id=c.id) desc,l.id
      limit 1
    ) a on true
  ), unified as (
    select l.booking_day,l.booking_time,l.expected,l.paid,
      case when l.state='done' or exists(select 1 from linked c where c.local_id=l.id and c.state='done')
        then 'done' else l.state end as state
    from local_bookings l
    union all
    select c.booking_day,c.booking_time,c.expected,null,c.state from linked c where c.local_id is null
      and not exists(select 1 from private.whatseli_club_requests b
        join public.estudio_reservas a on a.id=b.eli_reservation_id where b.id=c.id)
    union all
    select r.booking_day,r.booking_time,r.expected,null,r.state from remote r where r.source='whatsapp'
      and not exists(select 1 from club_bookings c where c.id=r.id)
      and not exists(select 1 from local_bookings l where l.id=r.id)
  ), days as (
    select p_from+n as report_day from generate_series(0,p_to-p_from) as n
  ), stats as (
    select d.report_day,
      count(*) filter(where u.state in ('booked','done')) as reserved,
      count(*) filter(where u.state='done') as completed,
      count(*) filter(where u.state in ('booked','requested')) as pending,
      count(*) filter(where u.state='requested') as to_confirm,
      count(*) filter(where u.state='rejected') as rejected,
      coalesce(sum(u.expected) filter(where u.state in ('booked','done')),0) as expected,
      coalesce(sum(u.paid),0) as paid,
      count(*) filter(where u.state='done' and u.paid is null) as paid_without_amount,
      count(*) filter(where u.state='booked' and u.booking_day+u.booking_time < p_now) as past_pending,
      count(*) filter(where u.state='booked' and u.booking_day+u.booking_time >= p_now) as remaining
    from days d left join unified u on u.booking_day=d.report_day group by d.report_day
  )
  select jsonb_build_object('days',jsonb_object_agg(report_day::text,to_jsonb(stats)-'report_day'),
    'undated_today',snapshot->'undated_today') into result from stats;
  return result;
end;
$$;
revoke all on function private.eli_booking_summary(date,date,timestamp) from public,anon,authenticated;

create function private.eli_booking_report_line(p_label text, p_day jsonb)
returns text language sql immutable set search_path = '' as $$
  select format('%s: %s reservadas, %s realizadas y %s pendientes (%s por confirmar). Canceladas: sin registro verificable. Importe previsto: %s CUP. Cobros con importe registrado: %s CUP.',
    p_label,p_day->>'reserved',p_day->>'completed',p_day->>'pending',p_day->>'to_confirm',
    replace(to_char((p_day->>'expected')::numeric,'FM99999999999999990.00'),'.',','),
    replace(to_char((p_day->>'paid')::numeric,'FM99999999999999990.00'),'.',',')) ||
    case when (p_day->>'paid_without_amount')::bigint > 0 then
      format(' Hay %s citas con cobro acreditado sin importe disponible.',p_day->>'paid_without_amount') else '' end ||
    case when (p_day->>'rejected')::bigint > 0 then
      format(' Solicitudes rechazadas antes de confirmar: %s.',p_day->>'rejected') else '' end;
$$;
revoke all on function private.eli_booking_report_line(text,jsonb) from public,anon,authenticated;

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
  agenda_summary jsonb;
  agenda_today jsonb;
  agenda_tomorrow jsonb;
  agenda_error text;
  agenda_text text;
  message_key uuid;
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
  if not found or (not p_corrected and (pref.last_report_day=report_day
      or extract(hour from local_now)<pref.report_hour)) then return; end if;

  begin
    agenda_summary := private.eli_booking_summary(report_day,report_day+1,local_now);
    agenda_today := agenda_summary->'days'->report_day::text;
    agenda_tomorrow := agenda_summary->'days'->(report_day+1)::text;
    agenda_text := private.eli_booking_report_line('Hoy',agenda_today)||E'\n'||
      private.eli_booking_report_line('Mañana',agenda_tomorrow);
    if (agenda_summary->>'undated_today')::bigint > 0 then
      agenda_text := agenda_text||format(E'\nHoy entraron %s solicitudes del Club sin fecha de cita.',
        agenda_summary->>'undated_today');
    end if;
  exception when others then
    if p_corrected then raise; end if;
    agenda_error := sqlstate;
    raise log 'ELI daily booking report failed (SQLSTATE %)', agenda_error;
    agenda_text := 'No pude verificar la agenda de EDDELI y Club ELI. Reintentaré la consulta. Error '||agenda_error||'.';
  end;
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

  if (agenda_today->>'past_pending')::bigint>0 then
    priorities:=array_append(priorities,'Revisa las citas pendientes cuya hora ya pasó y confirma su estado.');
  end if;
  if pending_club>0 then
    priorities:=array_append(priorities,'Revisa las solicitudes de la bandeja de importación del Club.');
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

  message_body:=format(E'Dairovis, %s del %s (hora de Cuba).\n\nAgenda del salón\n%s\nBandeja de importación del Club: %s solicitudes.\nAcademia: %s matrículas pendientes y %s cursos publicados sin módulos publicados.\nOperación: %s.\nWhatsEli: %s dispositivos de tu cuenta aptos para recibir avisos.',
    case when p_corrected then 'informe corregido' else 'informe diario' end,
    report_day,agenda_text,pending_club,pending_enrollments,courses_without_modules,
    case when recent_probes=0 then 'sin mediciones recientes de servicios'
         else format('%s incidencias confirmadas en %s comprobaciones recientes',confirmed_incidents,recent_probes) end,
    active_push_devices);
  if cardinality(priorities)>0 then
    message_body:=message_body||E'\n\nQué revisar\n• '||array_to_string(priorities,E'\n• ');
  elsif agenda_error is null then
    message_body:=message_body||E'\n\nLa revisión no encontró pendientes en estos controles.';
  end if;
  message_key := md5(
    case when p_corrected then 'eli-admin-daily-report-corrected:'
         when agenda_error is not null then 'eli-admin-daily-report-error:'
         else 'eli-admin-daily-report:' end ||owner_id_value::text||':'||report_day::text
  )::uuid;
  insert into public.whatseli_messages(user_id,request_id,sender,body)
  values(owner_id_value,message_key,'eli',message_body)
  on conflict (user_id,request_id,sender) do nothing;
  if agenda_error is null and not p_corrected then
    update private.eli_daily_report_preferences set last_report_day=report_day where owner_id=owner_id_value;
  end if;
end;
$function$;

revoke all on function private.eli_send_daily_booking_report(boolean) from public,anon,authenticated;

create or replace function private.eli_dispatch_daily_report()
returns void language sql set search_path = '' as $$
  select private.eli_send_daily_booking_report(false);
$$;

CREATE OR REPLACE FUNCTION private.whatseli_run_agenda_checkin(p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c record; local_now timestamp := p_now at time zone 'America/Havana';
 slot_at timestamp := date_trunc('hour',local_now); hour_now integer := extract(hour from local_now);
 next_count bigint; future_count bigint; summary jsonb; agenda_text text; request_key uuid; sent_count integer:=0;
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
  begin
    summary := private.eli_booking_summary(local_now::date,local_now::date+3,local_now);
    next_count := (summary->'days'->(local_now::date::text)->>'remaining')::bigint;
    select sum((value->>'reserved')::bigint-(value->>'completed')::bigint)
      into future_count from jsonb_each(summary->'days') where key<>local_now::date::text;
    agenda_text := format('Hay %s citas pendientes para lo que queda de hoy y %s para los próximos tres días.',next_count,future_count);
  exception when others then
    raise log 'ELI agenda check-in failed (SQLSTATE %)',sqlstate;
    agenda_text := 'No pude verificar las citas de la agenda y del Club ELI. Error '||sqlstate||'.';
  end;
  request_key:=gen_random_uuid();
  insert into private.whatseli_agenda_checkin_log(user_id,slot,request_id) values(c.user_id,slot_at,request_key);
  insert into public.whatseli_messages(user_id,request_id,sender,body) values
   (c.user_id,request_key,'eli',agenda_text||' ¿Tienes alguna cita por registrar, confirmar, modificar o cancelar?');
  sent_count:=sent_count+1;
 end loop;
 return sent_count;
end;$function$;
