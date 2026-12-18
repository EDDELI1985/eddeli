-- Disposable empty PostgreSQL only. No outbound connections. Role, time and bridge fixtures.
begin;
set local statement_timeout='15s';
set local plpgsql.check_asserts=on;
create schema club; create schema auth; create schema private; create schema vault;
create schema net; create schema cron; create schema eli_gift; create schema extensions;
create role anon; create role authenticated;
create extension pgcrypto schema extensions;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create table vault.decrypted_secrets(name text,decrypted_secret text);
insert into vault.decrypted_secrets values ('eli_booking_report_bridge',repeat('a',64));
create table cron.job(jobid bigint, schedule text, command text, nodename text, nodeport integer, database text, username text, active boolean, jobname text);
create table cron.job_run_details(jobid bigint, runid bigint, job_pid integer, database text, username text, command text, status text, return_message text, start_time timestamp with time zone, end_time timestamp with time zone);
create table eli_gift.cards(request_id uuid, qr uuid, payment_ref text, issued_by uuid, issued_at timestamp with time zone, initial numeric(12,2), balance numeric(12,2), revision integer, blocked_at timestamp with time zone);
create table net._http_response(id bigint, status_code integer, content_type text, headers jsonb, content text, timed_out boolean, error_msg text, created timestamp with time zone);
create table private.eli_admin_memory(owner_id uuid, request_id uuid, note text, created_at timestamp with time zone, archived_at timestamp with time zone, kind text, completed_at timestamp with time zone, diagnostic_state text, diagnostic_evidence jsonb, diagnostic_checked_at timestamp with time zone, diagnostic_plan text, diagnostic_retries integer, incident_service text, incident_start timestamp with time zone, memory_key text);
create table private.eli_agenda_cancellations(booking_id uuid, appointment_day date, created_at timestamp with time zone, source_was_club boolean, cancelled_at timestamp with time zone);
create table private.eli_control_audit(id bigint, actor uuid, happened_at timestamp with time zone, action text, request_id uuid);
create table private.eli_control_probe(name text, url text, request_id bigint, requested_at timestamp with time zone, checked_at timestamp with time zone, healthy boolean, http_status integer, incident_since timestamp with time zone, recovered_at timestamp with time zone, detail text, consecutive_failures integer);
create table private.eli_control_state(singleton boolean, measured_at timestamp with time zone, metrics jsonb);
create table private.eli_daily_report_preferences(owner_id uuid, enabled boolean, report_hour integer, last_report_day date);
create table private.eli_gift_notice_outbox(card_qr uuid, next_attempt timestamp with time zone);
create table private.eli_groq_quota(owner_id uuid, observed_at timestamp with time zone, http_status integer, remaining_requests integer, remaining_tokens integer);
create table private.eli_operation_task(owner_id uuid, id uuid, objective text, plan text[], evidence jsonb, step integer, attempts integer, state text, created_at timestamp with time zone, updated_at timestamp with time zone);
create table private.eli_private_notice_checks(owner_id uuid, category text, affected bigint);
create table private.eli_service_events(id bigint, service text, occurred_at timestamp with time zone, state text, http_status integer);
create table private.eli_v27_tasks(id uuid, actor uuid, objective text, notify_owner boolean, status text, plan text[], evidence jsonb, cursor integer, attempts integer, last_error text, lease uuid, ready_at timestamp with time zone, lease_until timestamp with time zone, approved_at timestamp with time zone, report_id uuid, created_at timestamp with time zone, updated_at timestamp with time zone);
create table private.whatseli_agenda_checkin_config(user_id uuid, enabled boolean, first_hour integer, last_hour integer, cadence_hours integer, workdays integer[]);
create table private.whatseli_agenda_checkin_log(user_id uuid, slot timestamp without time zone, request_id uuid, reply_message_id bigint, expired_at timestamp with time zone);
create table private.whatseli_club_requests(id uuid, name text, phone text, service text, requested_date date, requested_time time without time zone, price integer, created_at timestamp with time zone, imported_at timestamp with time zone, eli_reservation_id uuid);
create table private.whatseli_email_dispatch(reservation_id uuid, kind text, claimed_at timestamp with time zone, status text, gmail_id text, finished_at timestamp with time zone);
create table private.whatseli_push_devices(endpoint text, user_id uuid, session_id uuid, updated_at timestamp with time zone, pending bigint, delivered bigint, next_attempt timestamp with time zone, failures integer, last_sent timestamp with time zone, p256dh text, auth_secret text);
create table private.whatseli_staff_reminders(user_id uuid, enabled boolean, hours smallint[], agenda_access_enabled boolean);
create table public.academy_modules(id uuid, course_id uuid, module_number integer, title text, content text, published boolean, title_en text, content_en text);
create table public.certificates(id uuid, student_id uuid, course_id uuid, certificate_code text, issued_at timestamp with time zone, recipient_name text, course_name text);
create table public.courses(id uuid, title text, slug text, description text, published boolean, created_at timestamp with time zone, title_en text, description_en text);
create table public.enrollments(id uuid, student_id uuid, course_id uuid, status text, enrolled_at timestamp with time zone);
create table public.estudio_reservas(id uuid, titular uuid, servicio_id text, nombre text, telefono text, fecha date, hora time without time zone, categoria text, servicio text, precio numeric(10,2), descuento numeric(10,2), total numeric(10,2), creado_en timestamp with time zone);
create table public.profiles(id uuid, full_name text, role text, created_at timestamp with time zone, phone text, country text, approval_status text, approval_updated_at timestamp with time zone, email text);
create table public.whatseli_contacts(user_id uuid, display_name text, phone text, updated_at timestamp with time zone);
create table public.whatseli_direct_messages(id bigint, thread_id uuid, sender_id uuid, request_id uuid, body text, created_at timestamp with time zone, delivered_at timestamp with time zone, read_at timestamp with time zone, revoked_at timestamp with time zone);
create table public.whatseli_messages(id bigint, user_id uuid, request_id uuid, sender text, body text, created_at timestamp with time zone);
create table public.whatseli_profile_details(user_id uuid, photo text, share_presence boolean, last_seen timestamp with time zone, discover_by_phone boolean);
create table public.whatseli_service_receipts(reservation_id uuid, amount_cup numeric(12,2), recorded_by uuid, recorded_at timestamp with time zone);
create table club.appointment_requests(id uuid, member_id bigint, service text, preference text, reward text, created_at timestamp with time zone, verification_snapshot jsonb);
create table club.booking_slots(booking_day date, booking_time time without time zone, bookings integer);
create table club.booking_stamp_approvals(booking_id uuid, approved_by uuid, approved_at timestamp with time zone);
create table club.members(id bigint, invitation_id uuid, access_token_hash bytea, name text, joined_at timestamp with time zone, given_name text, family_name text, phone text, email text, password_hash text, failed_logins integer, login_retry_at timestamp with time zone, password_reset_hash bytea, password_reset_until timestamp with time zone, membership_state text);
create table club.public_booking_requests(id uuid, name text, phone text, service text, requested_date date, requested_time time without time zone, price integer, member_id bigint, created_at timestamp with time zone);
create table club.qr_stamp_scans(booking_id uuid, scanned_at timestamp with time zone);
create table club.visits(id bigint, member_id bigint, reference text, service text, redeemed_reward text, paid_at timestamp with time zone, service_detail text);
create table public.eli_whatsapp_appointment_intake(id uuid, message_id text, representative_phone text, client_name text, client_phone text, service text, appointment_date date, appointment_time time without time zone, notes text, reminders_requested boolean, status text, created_at timestamp with time zone);
CREATE UNIQUE INDEX eli_service_events_pkey ON private.eli_service_events USING btree (id);
CREATE UNIQUE INDEX eli_operation_task_pkey ON private.eli_operation_task USING btree (owner_id, id);
CREATE UNIQUE INDEX whatseli_messages_pkey ON public.whatseli_messages USING btree (id);
CREATE UNIQUE INDEX whatseli_messages_user_id_request_id_sender_key ON public.whatseli_messages USING btree (user_id, request_id, sender);
CREATE UNIQUE INDEX eli_control_state_pkey ON private.eli_control_state USING btree (singleton);
CREATE UNIQUE INDEX eli_control_probe_pkey ON private.eli_control_probe USING btree (name);
CREATE UNIQUE INDEX eli_private_notice_checks_pkey ON private.eli_private_notice_checks USING btree (owner_id, category);
CREATE UNIQUE INDEX eli_agenda_cancellations_pkey ON private.eli_agenda_cancellations USING btree (booking_id);
alter table private.eli_admin_memory add primary key(owner_id,request_id),alter created_at set default now(),alter diagnostic_retries set default 0;
create unique index incident_episode on private.eli_admin_memory(incident_service,incident_start) where incident_service is not null;
alter table public.whatseli_messages alter id set not null;
alter table public.whatseli_messages alter id add generated always as identity,alter created_at set default now();
alter table private.eli_v27_tasks add primary key(id),alter plan set default '{}',alter evidence set default '[]',alter cursor set default 0,alter attempts set default 0,alter status set default 'queued',alter ready_at set default now(),alter updated_at set default now(),alter created_at set default now();
alter table private.eli_agenda_cancellations alter cancelled_at set default now();
alter table private.eli_service_events alter id set not null;
alter table private.eli_service_events alter id add generated always as identity,alter occurred_at set default now();
alter table private.eli_control_audit alter id set not null;
alter table private.eli_control_audit alter id add generated always as identity,alter happened_at set default now();
alter table club.booking_slots add primary key(booking_day,booking_time);
create function auth.uid() returns uuid language sql stable as $$ select current_setting('qa.actor')::uuid $$;
create function private.eddeli_is_admin() returns boolean language sql stable as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and approval_status='approved') $$;
create sequence net.requests;
create function net.http_get(url text,headers jsonb,timeout_milliseconds integer) returns bigint language sql as $$ select nextval('net.requests') $$;
create function private.whatseli_push_session_active(uuid,uuid) returns boolean language sql as $$ select true $$;
CREATE OR REPLACE FUNCTION private.eli_booking_evidence(p_from date, p_to date, p_now timestamp without time zone, p_owner_details boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  bridge_key text;
  gateway_key text;

  snapshot jsonb;
  club_verified boolean := true;
  result jsonb;
begin
  if p_from is null or p_to is null or p_to - p_from not between 0 and 3 then
    raise invalid_parameter_value;
  end if;
  begin
    if current_setting('qa.club',true)='off' then raise exception 'offline'; end if;
    snapshot:=public.eli_booking_report_source(p_from,p_to,repeat('a',64),p_owner_details);
    if (snapshot->>'version') is distinct from '1'
       or (snapshot->>'from') is distinct from p_from::text
       or (snapshot->>'to') is distinct from p_to::text
       or jsonb_typeof(snapshot->'bookings') is distinct from 'array'
       or jsonb_typeof(snapshot->'undated_today') is distinct from 'number' then
      raise exception 'La fuente de citas del Club devolvió una respuesta incompleta';
    end if;

    if p_owner_details and ((snapshot->>'detail_version') is distinct from '1'
        or jsonb_typeof(snapshot->'created') is distinct from 'array'
        or jsonb_typeof(snapshot->'membership') is distinct from 'object') then
      raise exception 'La fuente de citas del Club no devolvió datos de creación o membresía';
    end if;
  exception when others then
    if not p_owner_details then raise; end if;
    club_verified := false;
    snapshot := '{"bookings":[],"created":[],"undated_today":null}'::jsonb;
    raise log 'ELI booking evidence: Club connection unavailable (SQLSTATE %)',sqlstate;
  end;
  with remote as materialized (
    select * from jsonb_to_recordset(snapshot->'bookings') as detail(
      id uuid, booking_day date, booking_time time, expected numeric, state text, source text, customer text, service text
    )
  ), local_bookings as (
    select r.id,r.fecha as booking_day,r.hora as booking_time,
      r.total as expected,s.amount_cup as paid,r.nombre as customer,r.servicio as service,
      case when s.reservation_id is not null then 'done' else 'booked' end as state
    from public.estudio_reservas r left join public.whatseli_service_receipts s on r.id=s.reservation_id
    where r.fecha between p_from and p_to
  ), club_bookings as (
    select r.* from remote r where r.source='club'
    union all
    select c.id,c.requested_date,c.requested_time,c.price::numeric*0.95,'requested','club',c.name,split_part(c.service,'|',2)
    from private.whatseli_club_requests c
    where club_verified and c.requested_date between p_from and p_to and c.imported_at is null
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
    select l.id,l.booking_day,l.booking_time,l.expected,l.paid,l.customer,l.service,
      case when l.state='done' or exists(select 1 from linked c where c.local_id=l.id and c.state='done')
        then 'done' else l.state end as state
    from local_bookings l
    union all
    select c.id,c.booking_day,c.booking_time,c.expected,null,c.customer,c.service,c.state from linked c where c.local_id is null
      and not exists(select 1 from public.estudio_reservas a where a.id=c.id)
      and not exists(select 1 from private.whatseli_club_requests b
        join public.estudio_reservas a on a.id=b.eli_reservation_id where b.id=c.id)
    union all
    select r.id,r.booking_day,r.booking_time,r.expected,null,r.customer,r.service,r.state from remote r where r.source='whatsapp'
      and not exists(select 1 from club_bookings c where c.id=r.id)
      and not exists(select 1 from public.estudio_reservas l where l.id=r.id)
  ), created as (
    select r.id,(r.creado_en at time zone 'America/Havana')::date as created_day
    from public.estudio_reservas r
    where r.creado_en >= p_from::timestamp at time zone 'America/Havana'
      and r.creado_en < (p_to+1)::timestamp at time zone 'America/Havana'
      and not exists(select 1 from private.whatseli_club_requests b where b.eli_reservation_id=r.id)
      and not exists(select 1 from jsonb_to_recordset(snapshot->'created') c(id uuid) where c.id=r.id)
    union
    select c.id,c.day from jsonb_to_recordset(snapshot->'created') c(id uuid,day date)
    union
    select c.booking_id,(c.created_at at time zone 'America/Havana')::date
    from private.eli_agenda_cancellations c
    where p_owner_details and not c.source_was_club
      and c.created_at >= p_from::timestamp at time zone 'America/Havana'
      and c.created_at < (p_to+1)::timestamp at time zone 'America/Havana'
      and not exists(select 1 from public.estudio_reservas r where r.id=c.booking_id)
      and not exists(select 1 from jsonb_to_recordset(snapshot->'created') r(id uuid) where r.id=c.booking_id)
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
    'undated_today',snapshot->'undated_today') ||
    case when p_owner_details then jsonb_build_object(
      'created', (select jsonb_object_agg(report_day::text,
        (select count(*) from created where created_day=report_day)) from days),
      'appointments',coalesce((select jsonb_agg(to_jsonb(a) order by a.booking_day,a.booking_time,a.id)
        from (select id,booking_day,booking_time,customer,service,state from unified
          order by booking_day,booking_time,id limit 40) a),'[]'::jsonb),
      'appointment_total',(select count(*) from unified),
      'membership',snapshot->'membership',
      'club_verified',club_verified,
      'cancellations',(select jsonb_object_agg(report_day::text,jsonb_build_object(
        'scheduled',(select count(*) from private.eli_agenda_cancellations c
          where c.appointment_day=report_day
            and not exists(select 1 from public.estudio_reservas r where r.id=c.booking_id)),
        'recorded',(select count(*) from private.eli_agenda_cancellations c
          where c.cancelled_at >= report_day::timestamp at time zone 'America/Havana'
            and c.cancelled_at < (report_day+1)::timestamp at time zone 'America/Havana'))) from days),
      'receipts', (select jsonb_object_agg(report_day::text,jsonb_build_object(
        'count',(select count(amount_cup) from public.whatseli_service_receipts s
          where s.recorded_at >= report_day::timestamp at time zone 'America/Havana'
            and s.recorded_at < (report_day+1)::timestamp at time zone 'America/Havana'),
        'total',(select coalesce(sum(s.amount_cup),0) from public.whatseli_service_receipts s
          where s.recorded_at >= report_day::timestamp at time zone 'America/Havana'
            and s.recorded_at < (report_day+1)::timestamp at time zone 'America/Havana'))) from days)
    ) else '{}'::jsonb end into result from stats;
  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION private.whatseli_send_staff_reminders(p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare local_now timestamp := p_now at time zone 'America/Havana';
declare local_hour integer := extract(hour from local_now);
declare sent_count integer; total_count integer; done_count integer; due_count integer; income numeric; tomorrow_count integer; summary text; question text;
begin
 if extract(isodow from local_now)=1 or extract(minute from local_now)>=15 then return 0; end if;
 if not exists(select 1 from private.whatseli_staff_reminders s join auth.users u on u.id=s.user_id join public.whatseli_contacts c on c.user_id=s.user_id where s.enabled and local_hour=any(s.hours) and u.email_confirmed_at is not null) then return 0;end if;
 select count(*),count(c.reservation_id),count(*) filter(where c.reservation_id is null and r.hora<local_now::time),coalesce(sum(c.amount_cup),0) into total_count,done_count,due_count,income from public.estudio_reservas r left join public.whatseli_service_receipts c on c.reservation_id=r.id where r.fecha=local_now::date;
 select count(*) into tomorrow_count from public.estudio_reservas where fecha=local_now::date+1;
 summary:=format('En la agenda de hoy veo %s citas registradas, %s servicios con cobro registrado y %s CUP anotados.',total_count,done_count,income);
 question:=case local_hour when 9 then '¿Tenemos citas nuevas que todavía no aparecen? Cuéntame qué tienes previsto para hoy.' when 11 then '¿Ha entrado alguna reserva por teléfono o WhatsApp que falte registrar? Si no has podido hacerlo, dime qué te lo impide.' when 13 then '¿Qué servicios se han realizado esta mañana? ¿Están registrados los cobros?' when 15 then '¿Hay citas nuevas o cambios para la tarde? ¿Necesitas ayuda para anotarlos?' when 17 then format('Vamos a revisar el cierre. Mañana hay %s citas registradas. ¿Falta registrar algún servicio, cobro o nueva reserva?',tomorrow_count) else '¿Cómo va la jornada? ¿Necesitas ayuda con la agenda?' end;
 if due_count>0 then summary:=summary||format(' Hay %s citas con hora pasada sin constancia de cobro. ¿Se realizaron, se aplazaron o falta anotarlas?',due_count);end if;
 insert into public.whatseli_messages(user_id,request_id,sender,body)
 select s.user_id,md5('whatseli-staff-reminder-v1:'||s.user_id::text||':'||local_now::date::text||':'||local_hour::text)::uuid,'eli',
 case when lower(u.email)='representative@example.invalid' then 'Elianne, ' else 'Hola, ' end||summary||E'\n\n'||question||E'\n\nAgenda: https://eddeli1985.github.io/eddeli/whatseli/agenda.html'
 from private.whatseli_staff_reminders s join auth.users u on u.id=s.user_id join public.whatseli_contacts c on c.user_id=s.user_id
 where s.enabled and local_hour=any(s.hours) and u.email_confirmed_at is not null
 on conflict(user_id,request_id,sender) do nothing;
 get diagnostics sent_count=row_count; return sent_count;
end$function$;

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

CREATE OR REPLACE FUNCTION public.eli_v27_worker(p_action text, p_id uuid DEFAULT NULL::uuid, p_lease uuid DEFAULT NULL::uuid, p_data jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  job private.eli_v27_tasks%rowtype;
  owner_id uuid := private.eli_owner_id();
  next_plan text[];
  step text;
  snapshot jsonb;
  daily jsonb;
  local_now timestamp := statement_timestamp() at time zone 'America/Havana';
  notice_key text;
  notice_body text;
  notice_id uuid;
begin
  if p_action = 'claim' then
    -- Expired authorizations and exhausted leases cannot become runnable again.
    update private.eli_v27_tasks set status = 'failed', lease = null, lease_until = null,
      last_error = case when actor is distinct from owner_id then 'permission' else 'expired' end,
      updated_at = now()
    where status in ('queued','working','approval') and (
      actor is distinct from owner_id or created_at < now() - interval '24 hours'
      or (status = 'working' and attempts >= 3 and lease_until <= now())
    );
    select * into job from private.eli_v27_tasks
      where actor = owner_id and ready_at <= now() and attempts < 3 and (
        status = 'queued' or (status = 'working' and lease_until <= now())
      ) order by ready_at, id limit 1 for update skip locked;
    if not found then return null; end if;
    update private.eli_v27_tasks set status = 'working', lease = gen_random_uuid(),
      lease_until = now() + interval '60 seconds', attempts = attempts + 1, updated_at = now()
      where id = job.id returning * into job;
    return to_jsonb(job);
  end if;

  select * into job from private.eli_v27_tasks
    where id = p_id and lease = p_lease and lease_until > now() and status = 'working' for update;
  if not found then return null; end if;
  if job.actor is distinct from owner_id or job.created_at < now() - interval '24 hours' then
    update private.eli_v27_tasks set status = 'failed', lease = null, lease_until = null,
      last_error = 'permission', updated_at = now() where id = job.id;
    return null;
  end if;

  step := job.plan[job.cursor + 1];
  if p_action = 'internal' and step = 'agenda' then
    -- Existing unified EDDELI/Club query. Persist only the aggregate counts.
    snapshot := private.eli_booking_evidence(local_now::date, local_now::date, local_now, true);
    daily := snapshot -> 'days' -> local_now::date::text;
    if snapshot -> 'club_verified' is distinct from 'true'::jsonb or daily is null then
      raise exception 'Agenda evidence unavailable';
    end if;
    return jsonb_build_object('day',local_now::date,'pending',daily->'pending','completed',daily->'completed',
      'to_confirm',daily->'to_confirm','club_verified',true);
  elsif p_action = 'internal' and step = 'academia' then
    return jsonb_build_object('courses',(select count(*) from public.courses),
      'enrollments',(select count(*) from public.enrollments));
  elsif p_action = 'plan' and cardinality(job.plan) = 0 then
    if jsonb_typeof(p_data) is distinct from 'array' or jsonb_array_length(p_data) not between 1 and 3 then
      raise invalid_parameter_value;
    end if;
    select array_agg(item order by ord) into next_plan
      from jsonb_array_elements_text(p_data) with ordinality as x(item,ord);
    if not (next_plan <@ array['agenda','academia','github']) or
        cardinality(next_plan) <> (select count(distinct item) from unnest(next_plan) as x(item)) then
      raise invalid_parameter_value;
    end if;
    update private.eli_v27_tasks set plan = next_plan, status = 'queued', ready_at = now(),
      attempts = 0, last_error = null where id = job.id;
  elsif p_action = 'evidence' and step is not null then
    if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text) > 1024 then
      raise invalid_parameter_value;
    end if;
    update private.eli_v27_tasks set
      evidence = evidence || jsonb_build_array(jsonb_build_object('tool',step,'data',p_data,'checked_at',now())),
      cursor = cursor + 1, ready_at = now(), attempts = 0, last_error = null,
      status = case when job.cursor + 1 < cardinality(job.plan) then 'queued'
        when notify_owner and approved_at is null then 'approval' else 'queued' end
      where id = job.id;
  elsif p_action = 'report' and step is null and (not job.notify_owner or job.approved_at is not null)
      and job.cursor > 0 and job.cursor = cardinality(job.plan)
      and jsonb_array_length(job.evidence) = job.cursor then
    if jsonb_typeof(p_data) is distinct from 'string' or char_length(p_data #>> '{}') not between 1 and 2200 then
      raise invalid_parameter_value;
    end if;
    notice_key := 'v27-task:' || job.id;
    notice_body := p_data #>> '{}';
    notice_id := md5('eli-private-notice:' || job.actor || ':' || notice_key)::uuid;
    perform private.eli_send_private_notice(notice_key, notice_body);
    if not exists (select 1 from public.whatseli_messages where user_id = job.actor
                 and request_id = notice_id and sender = 'eli' and body = notice_body) then
      raise exception 'Private report could not be verified';
    end if;
    update private.eli_v27_tasks set status = 'completed', report_id = notice_id,
      attempts = 0, last_error = null where id = job.id;
  elsif p_action in ('retry','fail') then
    if coalesce(p_data #>> '{}','') not in ('temporary','invalid_plan','unsupported','unverified','configuration') then
      raise invalid_parameter_value;
    end if;
    update private.eli_v27_tasks set last_error = p_data #>> '{}',
      status = case when p_action = 'fail' or attempts >= 3 then 'failed' else 'queued' end,
      ready_at = now() + interval '1 minute' * attempts where id = job.id;
  else
    raise invalid_parameter_value;
  end if;
  update private.eli_v27_tasks set lease = null, lease_until = null, updated_at = now()
    where id = job.id returning * into job;
  return to_jsonb(job);
end;
$function$;

CREATE OR REPLACE FUNCTION public.eli_v27_chat(p_actor uuid, p_action text, p_id uuid, p_objective text DEFAULT NULL::text, p_notify boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  job private.eli_v27_tasks%rowtype;
begin
  if p_actor is null or p_actor is distinct from private.eli_owner_id() then
    raise insufficient_privilege using message = 'ELI V27: owner only';
  end if;
  if p_action = 'enqueue' then
    perform pg_advisory_xact_lock(hashtextextended('eli-v27:' || p_actor, 0));
    if not exists (select 1 from private.eli_v27_tasks where id = p_id and actor = p_actor)
       and (select count(*) from private.eli_v27_tasks where actor = p_actor
            and (status in ('queued','working','approval') or created_at > now() - interval '1 hour')) >= 8 then
      return jsonb_build_object('error','limit');
    end if;
    -- A verified owner explicitly requesting a private report authorizes only its delivery.
    insert into private.eli_v27_tasks (id, actor, objective, notify_owner, approved_at)
      values (p_id, p_actor, trim(p_objective), p_notify, case when p_notify then now() else null end)
      on conflict (id) do nothing;
  end if;

  select * into job from private.eli_v27_tasks where id = p_id and actor = p_actor for update;
  if not found then return null; end if;
  if job.status in ('queued','working','approval') and job.created_at < now() - interval '24 hours' then
    update private.eli_v27_tasks set status = 'failed', lease = null, lease_until = null,
      last_error = 'expired', updated_at = now() where id = p_id returning * into job;
  elsif p_action = 'approve' and job.status = 'approval' then
    update private.eli_v27_tasks set status = 'queued', approved_at = now(), ready_at = now(), updated_at = now()
      where id = p_id returning * into job;
  elsif p_action = 'cancel' and job.status in ('queued','working','approval') then
    update private.eli_v27_tasks set status = 'cancelled', lease = null, lease_until = null, updated_at = now()
      where id = p_id returning * into job;
  end if;
  return to_jsonb(job) - array['actor','lease','lease_until'];
end;
$function$;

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
   'Dispositivos push pendientes y ya elegibles',(select count(*) from private.whatseli_push_devices where pending>0 and coalesce(next_attempt,now())<=now() and updated_at>now()-interval '90 days'),
   'Dispositivos push en espera programada',(select count(*) from private.whatseli_push_devices where pending>0 and next_attempt>now() and updated_at>now()-interval '90 days'),
   'Dispositivos push con fallos registrados',(select count(*) from private.whatseli_push_devices where failures>0 and updated_at>now()-interval '90 days'),
   'Correos de cita en revisión',(select count(*) from private.whatseli_email_dispatch where status='review'));
  limits:='Un mensaje sin acuse no demuestra que haya fallado. next_attempt distingue espera programada de trabajo elegible. No se registra aquí la respuesta exacta del proveedor.';
 when 'agenda' then
  report:=jsonb_build_object(
   'Solicitudes Club sin importar',(select count(*) from private.whatseli_club_requests where imported_at is null),
   'Citas registradas hoy en Cuba',(select count(*) from public.estudio_reservas where fecha=(now() at time zone 'America/Havana')::date),
   'Consultas a Elianne vencidas en 24 h',(select count(*) from private.whatseli_agenda_checkin_log l join auth.users u on u.id=l.user_id where lower(u.email)='representative@example.invalid' and slot>=now()-interval '24 hours' and expired_at is not null and reply_message_id is null),
   'Consultas a Elianne contestadas en 24 h',(select count(*) from private.whatseli_agenda_checkin_log l join auth.users u on u.id=l.user_id where lower(u.email)='representative@example.invalid' and slot>=now()-interval '24 hours' and reply_message_id is not null));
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
end $function$;

CREATE OR REPLACE FUNCTION private.eli_control_collect()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  probe record;
  response record;
  ok boolean;
  status integer;
  detail_text text;
  requested bigint;
begin
  if not pg_try_advisory_xact_lock(60173821) then return; end if;
  insert into private.eli_control_state(singleton, measured_at, metrics)
  select true, now(), jsonb_build_object(
    'registered', (select count(*) from auth.users),
    'whatseli_recent_presence', (select count(*) from public.whatseli_profile_details where last_seen >= now() - interval '15 minutes'),
    'whatseli_messages_24h', (select count(*) from public.whatseli_direct_messages where created_at >= now() - interval '24 hours' and revoked_at is null),
    'whatseli_undelivered_24h', (select count(*) from public.whatseli_direct_messages where created_at between now() - interval '24 hours' and now() - interval '15 minutes' and revoked_at is null and delivered_at is null),
    'eli_replies_24h', (select count(*) from public.whatseli_messages where created_at >= now() - interval '24 hours' and sender = 'eli'),
    'cuba_reservations_today', (select count(*) from public.estudio_reservas where fecha = (now() at time zone 'America/Havana')::date),
    'academy_published_courses', (select count(*) from public.courses where published),
    'academy_certificates', (select count(*) from public.certificates),
    'club_import_pending', (select count(*) from private.whatseli_club_requests where imported_at is null),
    'elianne_checkins_24h', (select count(*) from private.whatseli_agenda_checkin_log l join auth.users u on u.id=l.user_id where lower(u.email)='representative@example.invalid' and l.slot >= now() - interval '24 hours'),
    'elianne_checkins_answered_24h', (select count(*) from private.whatseli_agenda_checkin_log l join auth.users u on u.id=l.user_id where lower(u.email)='representative@example.invalid' and l.slot >= now() - interval '24 hours' and l.reply_message_id is not null)
  )
  on conflict (singleton) do update set measured_at=excluded.measured_at, metrics=excluded.metrics;

  for probe in select * from private.eli_control_probe order by name loop
    if probe.request_id is not null then
      select * into response from net._http_response where id=probe.request_id;
      if not found and probe.requested_at > now() - interval '5 minutes' then continue; end if;
      status := response.status_code;
      ok := coalesce(status between 200 and 299 or (probe.name = 'Club ELI · API' and status = 401), false);
      detail_text := null;
      if ok and probe.name = 'GitHub' then
        detail_text := substring(response.content from '"sha"[[:space:]]*:[[:space:]]*"([a-f0-9]{40})"');
        ok := detail_text is not null;
      end if;
      update private.eli_control_probe
      set checked_at=coalesce(response.created,now()), healthy=ok, http_status=status, detail=detail_text,
          incident_since=case when ok then null else coalesce(incident_since,now()) end,
          recovered_at=case when ok and healthy is false then now() else recovered_at end
      where name=probe.name;
    end if;
    requested := net.http_get(probe.url, headers := '{"Accept":"*/*","User-Agent":"EDDELI-Control"}'::jsonb, timeout_milliseconds := 6000);
    update private.eli_control_probe set request_id=requested, requested_at=now() where name=probe.name;
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION public.eli_control_read()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.eli_control_is_owner() then
    raise exception 'Acceso reservado a la administradora general' using errcode='42501';
  end if;
  return jsonb_build_object(
    'administrator','Dairovis',
    'measured_at',(select measured_at from private.eli_control_state),
    'metrics',coalesce((select metrics from private.eli_control_state),'{}') || jsonb_build_object(
      'push_pending',(select coalesce(sum(d.pending - d.delivered),0)
        from private.whatseli_push_devices d
        where d.pending > d.delivered and d.updated_at > now() - interval '90 days'),
      'push_devices_with_failures',(select count(*) from private.whatseli_push_devices where failures > 0 and updated_at > now() - interval '90 days'),
      'email_claimed',(select count(*) from private.whatseli_email_dispatch where status='claimed'),
      'email_sent',(select count(*) from private.whatseli_email_dispatch where status='sent'),
      'email_review',(select count(*) from private.whatseli_email_dispatch where status='review'),
      'elianne_cadence',(select c.cadence_hours from private.whatseli_agenda_checkin_config c join auth.users u on u.id=c.user_id
         where c.enabled and lower(u.email)='representative@example.invalid')
    ),
    'services',(select jsonb_agg(to_jsonb(p) order by p.name) from (
      select name, checked_at, healthy, http_status, incident_since, recovered_at, detail
      from private.eli_control_probe
    ) p),
    'jobs',(select jsonb_agg(to_jsonb(j) order by j.jobname) from (
      select jobname, schedule, active,
        (select r.status from cron.job_run_details r where r.jobid=c.jobid order by r.runid desc limit 1) as last_status,
        (select r.start_time from cron.job_run_details r where r.jobid=c.jobid order by r.runid desc limit 1) as last_run
      from cron.job c
      where jobname in ('eli-control-monitor','whatseli-staff-reminders','whatseli-push-dispatch','whatseli-agenda-checkin')
    ) j),
    'repairs',(select coalesce(jsonb_agg(a order by a.happened_at desc),'[]') from (
      select happened_at, action from private.eli_control_audit order by id desc limit 20
    ) a)
  );
end;
$function$;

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
    select 'operations-pending',count(*),
      'Tareas pendientes. Hay %s tareas de ELI sin completar desde hace más de 24 horas.'
    from private.eli_operation_task where owner_id=owner and state not in ('complete','failed')
      and updated_at < now()-interval '24 hours'
  loop
    select c.affected into previous from private.eli_private_notice_checks c
    where c.owner_id=owner and c.category=item.category;
    if item.affected > coalesce(previous,0) then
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

CREATE OR REPLACE FUNCTION public.eli_agenda_work(p_day date DEFAULT NULL::date, p_request uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare req private.whatseli_club_requests%rowtype; chosen text; matches bigint; new_id uuid; day date;
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 if p_request is null then
  day:=coalesce(p_day,(now() at time zone 'America/Havana')::date);
  return jsonb_build_object('fecha',day,
   'reservas',(select count(*) from private.whatseli_staff_agenda(day)),
   'realizadas',(select count(*) from private.whatseli_staff_agenda(day) a where a.realizada),
   'pendientes',(select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (
    select c.id,c.requested_time as hora,c.service as servicio,
      exists(select 1 from public.estudio_reservas r where r.fecha=day and r.hora=c.requested_time) as ocupado
    from private.whatseli_club_requests c where c.requested_date=day and c.eli_reservation_id is null
    order by c.requested_time,c.id limit 8) q));
 end if;
 select * into req from private.whatseli_club_requests where id=p_request for update;
 if not found then return '{"estado":"no_encontrada"}'; end if;
 if req.eli_reservation_id is not null then return jsonb_build_object('estado','ya_importada','reserva',req.eli_reservation_id); end if;
 if req.requested_date is null or req.requested_time is null or (req.requested_date+req.requested_time) at time zone 'America/Havana'<=now() then return '{"estado":"horario_pasado"}'; end if;
 select min(id),count(*) into chosen,matches from public.estudio_servicios
 where lower(btrim(servicio))=lower(btrim(req.service)) and precio=req.price;
 if matches<>1 then return '{"estado":"servicio_por_revisar"}';end if;
 perform pg_advisory_xact_lock(hashtextextended(req.requested_date::text||':'||req.phone,0));
 if exists(select 1 from public.estudio_reservas r where r.fecha=req.requested_date and regexp_replace(r.telefono,'[^0-9]','','g')=req.phone) then
  return '{"estado":"reserva_existente_por_revisar"}';
 end if;
 begin
  new_id:=private.whatseli_staff_book(req.requested_date,req.requested_time,req.name,req.phone,chosen);
 exception when unique_violation then
  if exists(select 1 from public.estudio_reservas where fecha=req.requested_date and hora=req.requested_time) then return '{"estado":"ocupado"}';end if;
  raise;
 end;
 if not exists(select 1 from public.estudio_reservas where id=new_id and fecha=req.requested_date and hora=req.requested_time) then raise exception 'Reserva no verificada';end if;
 update private.whatseli_club_requests set eli_reservation_id=new_id where id=p_request;
 insert into private.eli_control_audit(actor,action) values(auth.uid(),'ELI: solicitud del Club confirmada y reserva verificada '||new_id);
 return jsonb_build_object('estado','confirmada','reserva',new_id,'fecha',req.requested_date,'hora',req.requested_time);
end $function$;

CREATE OR REPLACE FUNCTION private.eli_booking_report_line(p_label text, p_day jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select format('%s: %s reservadas, %s realizadas y %s pendientes (%s por confirmar). Canceladas: sin registro verificable. Importe previsto: %s CUP. Cobros con importe registrado: %s CUP.',
    p_label,p_day->>'reserved',p_day->>'completed',p_day->>'pending',p_day->>'to_confirm',
    replace(to_char((p_day->>'expected')::numeric,'FM99999999999999990.00'),'.',','),
    replace(to_char((p_day->>'paid')::numeric,'FM99999999999999990.00'),'.',',')) ||
    case when (p_day->>'paid_without_amount')::bigint > 0 then
      format(' Hay %s citas con cobro acreditado sin importe disponible.',p_day->>'paid_without_amount') else '' end ||
    case when (p_day->>'rejected')::bigint > 0 then
      format(' Solicitudes rechazadas antes de confirmar: %s.',p_day->>'rejected') else '' end;
$function$;

CREATE OR REPLACE FUNCTION private.eli_owner_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select u.id from auth.users u join public.profiles p on p.id=u.id
 where lower(u.email)='owner@example.invalid' and u.email_confirmed_at is not null and p.role='admin' and p.approval_status='approved'
$function$;

CREATE OR REPLACE FUNCTION private.eli_send_private_notice(event_key text, message_body text)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  with sent as (
    insert into public.whatseli_messages(user_id, request_id, sender, body)
    select c.user_id, md5('eli-private-notice:' || c.user_id || ':' || event_key)::uuid,
           'eli', message_body
    from public.whatseli_contacts c
    where c.user_id = private.eli_owner_id()
    on conflict (user_id, request_id, sender) do nothing
    returning id
  )
  select exists(select 1 from sent)
$function$;

CREATE OR REPLACE FUNCTION private.eli_control_is_owner()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.eddeli_is_admin() and exists (
    select 1 from auth.users u
    where u.id = auth.uid() and lower(u.email) = 'owner@example.invalid'
      and u.email_confirmed_at is not null
  );
$function$;

CREATE OR REPLACE FUNCTION private.eli_record_service_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.healthy is distinct from old.healthy and (new.healthy is false or old.healthy is false and new.healthy is true) then
  insert into private.eli_service_events(service,state,http_status) values(new.name,case when new.healthy then 'recovered' else 'incident' end,new.http_status);
 end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION public.eli_operational_repair(p_action text, p_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j record; t record; pending bigint; latest text; enabled boolean;
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 if p_action in ('inspect_push','resume_push') then
  perform pg_advisory_xact_lock(60173822);
  select jobid,active into j from cron.job where jobname='whatseli-push-dispatch' and username=current_user;
  if not found then return jsonb_build_object('estado','sin_tarea'); end if;
  select count(*) into pending
  from private.whatseli_push_devices d
  where d.pending > d.delivered
    and d.next_attempt <= now()
    and d.updated_at > now() - interval '90 days'
    and private.whatseli_push_session_active(d.user_id, d.session_id);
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
end $function$;

CREATE OR REPLACE FUNCTION public.club_available_booking_times(p_date date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(to_char(p_date+available.hour,'HH24:MI')
    order by available.hour),'[]'::jsonb)
  from (select make_time(h,0,0) as hour from generate_series(9,17) h) available
  where extract(isodow from p_date)<>1
    and p_date+available.hour>now() at time zone 'America/Havana'
    and not exists(select 1 from club.booking_slots s
      where s.booking_day=p_date and s.booking_time=available.hour);
$function$;

CREATE OR REPLACE FUNCTION club.guard_booking_slot()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op='UPDATE' and (new.requested_date,new.requested_time) is not distinct from
      (old.requested_date,old.requested_time) then
    return new;
  end if;
  if tg_op <> 'DELETE' then
    if extract(isodow from new.requested_date)=1
      or new.requested_time not between time '09:00' and time '17:00'
      or extract(minute from new.requested_time)<>0
      or extract(second from new.requested_time)<>0
      or new.requested_date+new.requested_time<=now() at time zone 'America/Havana' then
      raise exception using errcode='22023',
        message='Selecciona un horario futuro de martes a domingo.';
    end if;
    insert into club.booking_slots(booking_day,booking_time,bookings)
      values(new.requested_date,new.requested_time,1)
      on conflict (booking_day,booking_time) do nothing;
    if not found then
      raise exception using errcode='23505',message='Ese horario ya está ocupado.';
    end if;
  end if;
  if tg_op <> 'INSERT' then
    update club.booking_slots set bookings=bookings-1
      where booking_day=old.requested_date and booking_time=old.requested_time;
    delete from club.booking_slots
      where booking_day=old.requested_date and booking_time=old.requested_time and bookings=0;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end
$function$;

CREATE OR REPLACE FUNCTION private.eli_capture_agenda_cancellation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into private.eli_agenda_cancellations(booking_id,appointment_day,created_at,source_was_club)
  values(old.id,old.fecha,old.creado_en,
    exists(select 1 from private.whatseli_club_requests b where b.eli_reservation_id=old.id))
  on conflict (booking_id) do update set appointment_day=excluded.appointment_day,
    created_at=excluded.created_at,source_was_club=excluded.source_was_club,cancelled_at=excluded.cancelled_at;
  return old;
end
$function$;

create trigger cancel_log after delete on public.estudio_reservas for each row execute function private.eli_capture_agenda_cancellation();
create trigger guard_booking_slot before insert or delete or update of requested_date,requested_time on club.public_booking_requests for each row execute function club.guard_booking_slot();
select set_config('qa.actor',gen_random_uuid()::text,true);
insert into auth.users values(auth.uid(),'owner@example.invalid',now()),(gen_random_uuid(),'representative@example.invalid',now()),(gen_random_uuid(),'client@example.invalid',now());
insert into public.profiles(id,role,approval_status) select id,split_part(email,'@',1),'approved' from auth.users;
update public.profiles set role='admin' where id=auth.uid();
insert into public.whatseli_contacts(user_id) select id from auth.users;
insert into private.whatseli_staff_reminders(user_id,enabled,hours) values(auth.uid(),true,'{9,11,13,15,17,20}');
insert into cron.job(jobid,jobname,active) select i,n,true from unnest(array['eli-control-monitor','whatseli-staff-reminders','whatseli-push-dispatch','whatseli-agenda-checkin','eli-v27-tasks','eli-gift-card-private-notices','eli-private-whatseli-notices','eli-diagnostic-tasks']) with ordinality j(n,i);
insert into cron.job_run_details(jobid,runid,start_time,status) select jobid,jobid,now(),'succeeded' from cron.job;

create function private.eli_dispatch_daily_report() returns void language sql as $$ select private.eli_send_daily_booking_report(false) $$;
CREATE OR REPLACE FUNCTION private.eli_run_diagnostic_tasks()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare task record; evidence jsonb;
begin
 for task in select owner_id,request_id,diagnostic_plan,incident_service from private.eli_admin_memory
 where diagnostic_state='queued' and archived_at is null and completed_at is null
 order by created_at limit 4 for update skip locked loop
  begin
   if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=task.owner_id and lower(u.email)='owner@example.invalid' and u.email_confirmed_at is not null and p.role='admin' and p.approval_status='approved') then
    raise insufficient_privilege;
   end if;
   evidence:=case when task.diagnostic_plan is null then private.eli_diagnostic_snapshot() else private.eli_investigate_plan(task.diagnostic_plan) end;
   update private.eli_admin_memory set diagnostic_state='verified',diagnostic_evidence=evidence,diagnostic_checked_at=now(),completed_at=now()
   where owner_id=task.owner_id and request_id=task.request_id;
  exception when others then
   update private.eli_admin_memory set diagnostic_state='blocked',diagnostic_evidence=jsonb_build_object('error','No se pudo verificar el diagnóstico','sqlstate',sqlstate),diagnostic_checked_at=now()
   where owner_id=task.owner_id and request_id=task.request_id;
  end;
  if task.diagnostic_plan is not null or task.incident_service is not null then
   begin
    insert into public.whatseli_messages(user_id,request_id,sender,body)
    select owner_id,gen_random_uuid(),'eli','Investigación finalizada ('||diagnostic_state||'). Consulta «Estado de mi auditoría». ID '||request_id
    from private.eli_admin_memory where owner_id=task.owner_id and request_id=task.request_id and diagnostic_state in ('verified','blocked')
    and exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=task.owner_id and lower(u.email)='owner@example.invalid' and u.email_confirmed_at is not null and p.role='admin' and p.approval_status='approved');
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

-- Club ELI only. No backfill. RLS without client policies.
create table club.eli_cancel_history(
 event_id uuid primary key default gen_random_uuid(),
 booking_id uuid not null, appointment_day date, appointment_time time,
 observed_at timestamptz not null default clock_timestamp()
);
alter table club.eli_cancel_history enable row level security;
revoke all on club.eli_cancel_history from public,anon,authenticated;
create index eli_cancel_day on club.eli_cancel_history(appointment_day);
create index eli_cancel_when on club.eli_cancel_history(observed_at);
create function club.eli_v28_cancel() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into club.eli_cancel_history(booking_id,appointment_day,appointment_time)
 values(old.id,old.requested_date,old.requested_time);
 return old;
end $$;
revoke all on function club.eli_v28_cancel() from public,anon,authenticated;
create trigger eli_v28_cancel after delete on club.public_booking_requests for each row execute function club.eli_v28_cancel();

create table club.eli_calendar_version(version integer primary key,activated_at timestamptz not null);
alter table club.eli_calendar_version enable row level security;
revoke all on club.eli_calendar_version from public,anon,authenticated;
insert into club.eli_calendar_version values(28,clock_timestamp());

CREATE OR REPLACE FUNCTION public.eli_booking_report_source(p_from date, p_to date, p_bridge_key text, p_owner_details boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  bridge_key text;
  result jsonb;
  v28_since timestamptz := (select activated_at from club.eli_calendar_version where version=28);
begin
  select decrypted_secret into bridge_key from vault.decrypted_secrets
  where name = 'eli_booking_report_bridge';
  if bridge_key is null or p_bridge_key is null or length(p_bridge_key) <> 64
     or extensions.digest(p_bridge_key,'sha256') <> extensions.digest(bridge_key,'sha256') then
    raise insufficient_privilege;
  end if;
  if p_from is null or p_to is null or p_to - p_from not between 0 and 3 then
    raise invalid_parameter_value;
  end if;

  with bookings as (
    select b.id, b.requested_date as booking_day, b.requested_time as booking_time,
      b.price::numeric * 0.95 as expected,
      case when
        (exists (select 1 from club.booking_stamp_approvals a where a.booking_id=b.id)
         or (not exists (select 1 from club.qr_stamp_scans s where s.booking_id=b.id)
             and exists (select 1 from club.visits v where v.reference='ebs-'||replace(b.id::text,'-',''))))
      then 'done' else 'booked' end as state, 'club'::text as source,
      case when p_owner_details then b.name end as customer, split_part(b.service,'|',2) as service
    from club.public_booking_requests b where b.requested_date between p_from and p_to
    union all
    select w.id, w.appointment_date, w.appointment_time, null::numeric,
      case w.status when 'accepted' then 'booked' when 'rejected' then 'rejected' else 'requested' end,
      'whatsapp',null::text,null::text
    from public.eli_whatsapp_appointment_intake w where w.appointment_date between p_from and p_to
  )
  select jsonb_build_object('version',1,'from',p_from,'to',p_to,
    'bookings',coalesce((select jsonb_agg(to_jsonb(s)) from bookings s),'[]'::jsonb),
    'undated_today',(select count(*) from club.appointment_requests a
      where (a.created_at at time zone 'America/Havana')::date=p_from
      and not exists(select 1 from club.public_booking_requests b where b.id=a.id))) ||
    case when p_owner_details then jsonb_build_object(
    'created',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'day',
       (b.created_at at time zone 'America/Havana')::date))
       from club.public_booking_requests b
       where b.created_at >= p_from::timestamp at time zone 'America/Havana'
         and b.created_at < (p_to+1)::timestamp at time zone 'America/Havana'),'[]'::jsonb),
    'membership',jsonb_build_object(
       'members',(select count(*) from club.members),
       'active',(select count(*) from club.members where membership_state='active'),
       'visits',(select count(*) from club.visits),
       'scans',(select count(*) from club.qr_stamp_scans),
       'benefits_used',(select count(*) from club.visits where redeemed_reward is not null and redeemed_reward::text not in ('','false','none'))),
    'detail_version',1,
    'calendar_version',28,
    'calendar_since',v28_since,
    'available',(select jsonb_object_agg((p_from+i)::text,public.club_available_booking_times(p_from+i))
       from generate_series(0,p_to-p_from) i),
    'cancelled',coalesce((select jsonb_agg(jsonb_build_object('id',h.booking_id,'day',h.appointment_day,
        'recorded',(h.observed_at at time zone 'America/Havana')::date))
      from club.eli_cancel_history h where h.appointment_day between p_from and p_to or
      (h.observed_at>=p_from::timestamp at time zone 'America/Havana' and
       h.observed_at<(p_to+1)::timestamp at time zone 'America/Havana')),'[]'::jsonb)) else '{}'::jsonb end
  into result;
  return result;
end;
$function$;

-- Apply after the Club migration. No schedule edits.
do $change$
declare f text := pg_get_functiondef('private.eli_booking_evidence(date,date,timestamp without time zone,boolean)'::regprocedure);
begin
 if strpos(f,$before$  ), created as ($before$)=0 then raise exception 'Unexpected baseline: eli_booking_evidence'; end if;
 f:=replace(f,$before$  ), created as ($before$,$after$  ), cancelled as (
    select coalesce(b.id,c.booking_id) id,c.appointment_day as scheduled_day,
      (c.cancelled_at at time zone 'America/Havana')::date as recorded_day
    from private.eli_agenda_cancellations c
    left join private.whatseli_club_requests b on b.eli_reservation_id=c.booking_id
    where c.appointment_day between p_from and p_to or
      (c.cancelled_at>=p_from::timestamp at time zone 'America/Havana' and
       c.cancelled_at<(p_to+1)::timestamp at time zone 'America/Havana')
    union
    select h.id,h.day,h.recorded from jsonb_to_recordset(coalesce(snapshot->'cancelled','[]')) h(id uuid,day date,recorded date)
  ), created as ($after$);
 if strpos(f,$before$select d.report_day,$before$)=0 then raise exception 'Unexpected baseline: eli_booking_evidence'; end if;
 f:=replace(f,$before$select d.report_day,$before$,$after$select d.report_day,
      count(*) filter(where u.state='booked') as confirmed,
      (select count(*) from (select z.booking_time from unified z
         where z.booking_day=d.report_day and z.state in ('booked','done') and z.booking_time is not null
         group by z.booking_time having count(distinct z.id)>1) conflicts) as conflicts,
      case when snapshot->>'calendar_version'='28' and jsonb_typeof(snapshot->'available'->(d.report_day::text))='array' then
        coalesce((select jsonb_agg(slot order by slot) from jsonb_array_elements_text(snapshot->'available'->(d.report_day::text)) s(slot)
          where d.report_day+slot::time>p_now and extract(isodow from d.report_day)<>1 and not exists(
            select 1 from unified z where z.booking_day=d.report_day and z.booking_time=slot::time
            and z.state in ('booked','done','requested'))),'[]'::jsonb) end as available,
      (select count(distinct c.id) from cancelled c where c.scheduled_day=d.report_day
        and not exists(select 1 from unified z where z.id=c.id or exists(
          select 1 from private.whatseli_club_requests b where b.id=c.id and b.eli_reservation_id=z.id))) as cancelled,
      snapshot->>'calendar_since' as calendar_since,$after$);
 if strpos(f,$before$        'scheduled',(select count(*) from private.eli_agenda_cancellations c
          where c.appointment_day=report_day
            and not exists(select 1 from public.estudio_reservas r where r.id=c.booking_id)),
        'recorded',(select count(*) from private.eli_agenda_cancellations c
          where c.cancelled_at >= report_day::timestamp at time zone 'America/Havana'
            and c.cancelled_at < (report_day+1)::timestamp at time zone 'America/Havana'))) from days),
$before$)=0 then raise exception 'Unexpected baseline: eli_booking_evidence'; end if;
 f:=replace(f,$before$        'scheduled',(select count(*) from private.eli_agenda_cancellations c
          where c.appointment_day=report_day
            and not exists(select 1 from public.estudio_reservas r where r.id=c.booking_id)),
        'recorded',(select count(*) from private.eli_agenda_cancellations c
          where c.cancelled_at >= report_day::timestamp at time zone 'America/Havana'
            and c.cancelled_at < (report_day+1)::timestamp at time zone 'America/Havana'))) from days),
$before$,$after$        'scheduled',(select cancelled from stats s where s.report_day=days.report_day),
        'recorded',(select count(distinct c.id) from cancelled c where c.recorded_day=days.report_day),
        'club_since',snapshot->>'calendar_since')) from days),
$after$);
 if strpos(f,$before$'appointments',coalesce$before$)=0 then raise exception 'Unexpected baseline: eli_booking_evidence'; end if;
 f:=replace(f,$before$'appointments',coalesce$before$,$after$'upcoming',coalesce((select jsonb_agg(jsonb_build_object('id',id,'fecha',booking_day,'hora',booking_time,'servicio',service))
         from unified where state='booked' and booking_day+booking_time>p_now and booking_day+booking_time<=p_now+interval '2 hours'),'[]'::jsonb),
      'appointments',coalesce$after$);
 execute f;
end $change$;
create function private.eli_v28_line(d jsonb) returns text language sql immutable set search_path='' as $$
 select case when d is null then 'Agenda sin verificar.' else
 format('EDDELI y Club ELI · %s programadas, %s confirmadas aún sin realizar, %s realizadas. %s pendientes, incluidas %s por confirmar. Cancelaciones registradas para la fecha · %s. %s Horas libres en Cuba · %s.',
 d->>'reserved',d->>'confirmed',d->>'completed',d->>'pending',d->>'to_confirm',d->>'cancelled',
 case when d->>'calendar_since' is null then 'Historial del Club sin verificar.' else 'Club desde '||left(d->>'calendar_since',10)||'.' end,
 case when jsonb_typeof(d->'available')='array' then coalesce((select string_agg(h,', ') from jsonb_array_elements_text(d->'available') s(h)),'ninguna') else 'sin verificar' end) end
$$;
revoke all on function private.eli_v28_line(jsonb) from public,anon,authenticated;
do $change$
declare f text := pg_get_functiondef('private.whatseli_send_staff_reminders(timestamp with time zone)'::regprocedure);
begin
 if strpos(f,$before$declare sent_count$before$)=0 then raise exception 'Unexpected baseline: whatseli_send_staff_reminders'; end if;
 f:=replace(f,$before$declare sent_count$before$,$after$declare snap jsonb; today jsonb;
declare sent_count$after$);
 if strpos(f,$before$ select count(*),count(c.reservation_id),count(*) filter(where c.reservation_id is null and r.hora<local_now::time),coalesce(sum(c.amount_cup),0) into total_count,done_count,due_count,income from public.estudio_reservas r left join public.whatseli_service_receipts c on c.reservation_id=r.id where r.fecha=local_now::date;
 select count(*) into tomorrow_count from public.estudio_reservas where fecha=local_now::date+1;
 summary:=format('En la agenda de hoy veo %s citas registradas, %s servicios con cobro registrado y %s CUP anotados.',total_count,done_count,income);
$before$)=0 then raise exception 'Unexpected baseline: whatseli_send_staff_reminders'; end if;
 f:=replace(f,$before$ select count(*),count(c.reservation_id),count(*) filter(where c.reservation_id is null and r.hora<local_now::time),coalesce(sum(c.amount_cup),0) into total_count,done_count,due_count,income from public.estudio_reservas r left join public.whatseli_service_receipts c on c.reservation_id=r.id where r.fecha=local_now::date;
 select count(*) into tomorrow_count from public.estudio_reservas where fecha=local_now::date+1;
 summary:=format('En la agenda de hoy veo %s citas registradas, %s servicios con cobro registrado y %s CUP anotados.',total_count,done_count,income);
$before$,$after$ if not exists(select 1 from private.whatseli_staff_reminders s
    where s.enabled and local_hour=any(s.hours) and not exists(
     select 1 from public.whatseli_messages m where m.user_id=s.user_id and m.sender='eli'
      and m.request_id=md5('whatseli-staff-reminder-v1:'||s.user_id::text||':'||local_now::date::text||':'||local_hour::text)::uuid)) then return 0; end if;
 snap:=private.eli_booking_evidence(local_now::date,local_now::date+1,local_now,true);
 today:=snap->'days'->(local_now::date::text);
 if snap->'club_verified'='true'::jsonb then
  due_count:=(today->>'past_pending')::integer;
  tomorrow_count:=(snap->'days'->((local_now::date+1)::text)->>'reserved')::integer;
  summary:=private.eli_v28_line(today)||format(' Cobros con importe registrado · %s CUP.',today->>'paid');
 else
  summary:='Agenda incompleta. No se pudo verificar el Club. Consulta la agenda antes de confirmar horarios.';
 end if;
$after$);
 if strpos(f,$before$when 17 then format$before$)=0 then raise exception 'Unexpected baseline: whatseli_send_staff_reminders'; end if;
 f:=replace(f,$before$when 17 then format$before$,$after$when 17 then case when tomorrow_count is null then 'Agenda de mañana sin verificar.' else format$after$);
 if strpos(f,$before$tomorrow_count) else$before$)=0 then raise exception 'Unexpected baseline: whatseli_send_staff_reminders'; end if;
 f:=replace(f,$before$tomorrow_count) else$before$,$after$tomorrow_count) end else$after$);
 if strpos(f,$before$sin constancia de cobro$before$)=0 then raise exception 'Unexpected baseline: whatseli_send_staff_reminders'; end if;
 f:=replace(f,$before$sin constancia de cobro$before$,$after$sin realización registrada$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('private.eli_send_daily_booking_report(boolean)'::regprocedure);
begin
 if strpos(f,$before$  message_key :=$before$)=0 then raise exception 'Unexpected baseline: eli_send_daily_booking_report'; end if;
 f:=replace(f,$before$  message_key :=$before$,$after$  declare snap jsonb:=private.eli_booking_evidence(report_day,report_day,local_now,true);
  begin
    message_body:=message_body||E'\n'||case when snap->'club_verified'='true'::jsonb then
       private.eli_v28_line(snap->'days'->(report_day::text)) else 'Agenda parcial. Club sin verificar.' end;
  end;
  message_key :=$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('public.eli_v27_worker(text,uuid,uuid,jsonb)'::regprocedure);
begin
 if strpos(f,$before$'to_confirm',daily->'to_confirm','club_verified',true$before$)=0 then raise exception 'Unexpected baseline: eli_v27_worker'; end if;
 f:=replace(f,$before$'to_confirm',daily->'to_confirm','club_verified',true$before$,$after$'to_confirm',daily->'to_confirm','club_verified',true,'confirmed',daily->'confirmed',
      'cancelled',daily->'cancelled','calendar_since',daily->'calendar_since','available',daily->'available','conflicts',daily->'conflicts'$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('private.eli_investigate_plan(text)'::regprocedure);
begin
 if strpos(f,$before$pending>0$before$)=0 then raise exception 'Unexpected baseline: eli_investigate_plan'; end if;
 f:=replace(f,$before$pending>0$before$,$after$pending>delivered$after$);
 if strpos(f,$before$ STABLE
$before$)=0 then raise exception 'Unexpected baseline: eli_investigate_plan'; end if;
 f:=replace(f,$before$ STABLE
$before$,$after$ VOLATILE
$after$);
 if strpos(f,$before$declare report jsonb;$before$)=0 then raise exception 'Unexpected baseline: eli_investigate_plan'; end if;
 f:=replace(f,$before$declare report jsonb;$before$,$after$declare snap jsonb; day_cuba date:=(now() at time zone 'America/Havana')::date; report jsonb;$after$);
 if strpos(f,$before$when 'agenda' then$before$)=0 then raise exception 'Unexpected baseline: eli_investigate_plan'; end if;
 f:=replace(f,$before$when 'agenda' then$before$,$after$when 'agenda' then
  snap:=private.eli_booking_evidence(day_cuba,day_cuba,now() at time zone 'America/Havana',true);$after$);
 if strpos(f,$before$(select count(*) from public.estudio_reservas where fecha=(now() at time zone 'America/Havana')::date)$before$)=0 then raise exception 'Unexpected baseline: eli_investigate_plan'; end if;
 f:=replace(f,$before$(select count(*) from public.estudio_reservas where fecha=(now() at time zone 'America/Havana')::date)$before$,$after$case when snap->'club_verified'='true'::jsonb then snap->'days'->(day_cuba::text)->'reserved' end,
   'Club verificado',snap->'club_verified'$after$);
 execute f;
end $change$;
-- Internal calls only. Existing cron supplies identity; no user-supplied command or SQL.
create function private.eli_v28_observe(k text, bad boolean, proof text, remedy text, restricted boolean default true,
 priority text default 'Alta', action_taken text default 'Diagnóstico registrado') returns void
 language plpgsql set search_path='' as $$
declare
 o uuid:=private.eli_owner_id(); t private.eli_admin_memory%rowtype;
 previous jsonb; previous_count int; result jsonb; sent boolean; ref uuid;
begin
 if o is null or bad is null then return; end if;
 perform pg_advisory_xact_lock(hashtextextended('v28:'||k,0));
 select * into t from private.eli_admin_memory where owner_id=o and incident_service='V28/'||k
    and archived_at is null and completed_at is null order by created_at desc limit 1 for update;
 if not bad then
   if t.request_id is not null then
     update private.eli_admin_memory set completed_at=clock_timestamp(),diagnostic_checked_at=clock_timestamp(),
       diagnostic_evidence=diagnostic_evidence||jsonb_build_object('outcome','Señal ausente en comprobación posterior',
       'verification',proof,'approval',false,'checked',clock_timestamp())
     where request_id=t.request_id and owner_id=o;
   end if;
   return;
 end if;
 if t.request_id is not null then
   if t.diagnostic_evidence->>'importance' is distinct from priority or t.diagnostic_evidence->>'approval' is distinct from restricted::text then
    perform private.eli_send_private_notice('v28-change:'||t.request_id||':'||priority||':'||restricted::text,
      format('ELI · %s · %s. %s. %s. %s. %s',priority,k,proof,action_taken,remedy,
      case when restricted then 'Dairovis, autoriza antes de intervenir.' else 'Seguimiento automático.' end));
   end if;
   if t.diagnostic_evidence->>'latest' is distinct from proof or t.diagnostic_evidence->>'approval' is distinct from restricted::text then
    update private.eli_admin_memory set diagnostic_checked_at=clock_timestamp(),
      diagnostic_evidence=diagnostic_evidence||jsonb_build_object('latest',proof,'approval',restricted,'importance',priority,'action',action_taken,'proposal',remedy)
     where owner_id=o and request_id=t.request_id;
   end if;
   return;
 end if;
 -- Retrieve the last disposition before making a decision. Never replay a privileged action.
 select count(*) into previous_count from private.eli_admin_memory
    where owner_id=o and incident_service in (k,'V28/'||k) and archived_at is null;
 select diagnostic_evidence into previous from private.eli_admin_memory where owner_id=o
    and incident_service='V28/'||k and archived_at is null order by incident_start desc limit 1;
 if previous->>'outcome'='Señal ausente en comprobación posterior' and previous->>'proof'=proof then
   remedy:='Reincidencia. Revisar la respuesta anterior antes de intervenir. '||remedy;
 end if;
 ref:=gen_random_uuid();
 result:=jsonb_build_object('proof',proof,'latest',proof,'importance',priority,'action',action_taken,
    'prior',previous_count,'prior_result',previous->>'outcome','prior_action',previous->>'action',
    'risk',case when restricted then 'Cambiar datos o servicios exige autorización' else 'Solo lectura y recuperación acotada' end,
    'alternative','Mantener la observación sin alterar datos ni permisos','proposal',remedy,
    'approval',restricted,'outcome','En seguimiento','checked',clock_timestamp());
 if not exists(select 1 from private.eli_admin_memory where owner_id=o and incident_service='V28/'||k
    and diagnostic_evidence->>'notified'='true' and created_at>now()-interval '6 hours' and
        diagnostic_evidence->>'importance'=priority) then
   sent:=private.eli_send_private_notice('v28:'||ref,format(E'ELI · %s · %s\nEvidencia · %s\nAntecedentes · %s\nAcción · %s\nPropuesta · %s\n%s',
     priority,k,proof,previous_count,action_taken,remedy,case when restricted then
       'Dairovis, se necesita tu autorización específica antes de intervenir. No se aplicaron cambios restringidos.'
       else 'Seguimiento automático sin cambios de permisos.' end));
 else sent:=false; end if;
 insert into private.eli_admin_memory(owner_id,request_id,note,kind,diagnostic_state,incident_service,incident_start,diagnostic_checked_at,diagnostic_evidence)
 values(o,ref,left(k||' · '||proof,700),'task','verified','V28/'||k,clock_timestamp(),clock_timestamp(),result||jsonb_build_object('notified',sent));
end $$;
revoke all on function private.eli_v28_observe(text,boolean,text,text,boolean,text,text) from public,anon,authenticated;

create function private.eli_v28_scan(snap jsonb) returns void language plpgsql set search_path='' as $$
declare
 o uuid:=private.eli_owner_id(); today date:=(now() at time zone 'America/Havana')::date;
 a jsonb:=snap->'days'->(today::text); verified boolean:=coalesce(snap->'club_verified'='true'::jsonb and a is not null,false);
 r record; n int; jobs text; repaired integer:=0;
begin
 if o is null or not pg_try_advisory_xact_lock(60173828) then return; end if;
 perform private.eli_v28_observe('Club · agenda',not verified,
   case when verified then 'Club y EDDELI consultados' else 'Respuesta del Club ausente o incompleta' end,
   'Comprobar el enlace y su autorización. No interpretar la falta de respuesta como cero reservas.');
 if verified then
   perform private.eli_v28_observe('Agenda · coincidencias',(a->>'conflicts')::int>0,
     format('%s horarios con reservas distintas tras cruzar referencias',(a->>'conflicts')),
     'Contrastar referencias y servicios. Una coincidencia de horario no demuestra duplicidad.');
   perform private.eli_v28_observe('Agenda · coherencia',
     (a->>'reserved')::int<>(a->>'confirmed')::int+(a->>'completed')::int or
     (a->>'pending')::int<>(a->>'confirmed')::int+(a->>'to_confirm')::int,
     format('Programadas %s, confirmadas %s, realizadas %s, pendientes %s, por confirmar %s',a->>'reserved',a->>'confirmed',a->>'completed',a->>'pending',a->>'to_confirm'),
     'Revisar el cruce entre la agenda y el Club antes de emitir una corrección.');
 end if;
 select string_agg(j.name||' ('||case when not coalesce(c.active,false) then 'inactiva o ausente'
    when d.status='failed' then 'fallida' else 'sin ejecución reciente' end||')',', ' order by j.name)
 into jobs from (values ('eli-control-monitor',40),('eli-diagnostic-tasks',16),('whatseli-push-dispatch',6),
 ('eli-v27-tasks',6),('whatseli-staff-reminders',25),('whatseli-agenda-checkin',25),('eli-gift-card-private-notices',6),
 ('eli-private-whatseli-notices',16)) j(name,minutes)
 left join cron.job c on c.jobname=j.name
 left join lateral(select status,start_time from cron.job_run_details d where d.jobid=c.jobid order by runid desc limit 1)d on true
 where not coalesce(c.active,false) or d.status='failed' or d.start_time is null or d.start_time<now()-j.minutes*interval '1 minute';
 perform private.eli_v28_observe('Automatizaciones',jobs is not null,coalesce(jobs,'Ocho tareas con actividad reciente'),
   'Consultar la última ejecución. Para reactivar una tarea se requiere confirmar su nombre y alcance.');
 -- At most two expired leases per monitor pass, only the current owner. Preserve attempts and checkpoints.
 for r in select id,cursor,attempts from private.eli_v27_tasks where actor=o and status='working' and attempts<3
    and lease_until<now()-interval '2 minutes' and created_at>now()-interval '24 hours'
    order by lease_until limit 2 for update skip locked loop
   update private.eli_v27_tasks set status='queued',lease=null,lease_until=null,ready_at=now(),updated_at=now(),
    last_error='temporary' where id=r.id and actor=o and status='working' and lease_until<now();
   if found and exists(select 1 from private.eli_v27_tasks where id=r.id and actor=o and status='queued'
       and cursor=r.cursor and attempts=r.attempts and lease is null) then
    repaired:=repaired+1;
    insert into private.eli_control_audit(actor,action) values(o,'V28 · recuperación autorizada de tarea propia '||r.id||' · reencolada y verificada en etapa '||r.cursor);
   end if;
 end loop;
 select count(*) into n from private.eli_v27_tasks where actor=o and
   ((status='queued' and ready_at<now()-interval '4 minutes') or (status='working' and lease_until<now()-interval '2 minutes'));
 perform private.eli_v28_observe('Ejecución de ELI',n>0 or repaired>0,format('%s detenidas, %s reencoladas con progreso conservado',n,repaired),
   'Verificar el próximo avance. No reiniciar etapas ya verificadas.',n>0,'Alta',case when repaired>0 then 'Recuperación local verificada. Resultado final pendiente' else 'Revisión de la cola' end);
 select count(*) into n from private.eli_v27_tasks t where actor=o and status='completed' and updated_at>=now()-interval '24 hours'
 and (cursor<>cardinality(plan) or cursor=0 or jsonb_array_length(evidence)<>cursor or
    not exists(select 1 from public.whatseli_messages m where m.user_id=o and m.sender='eli' and m.request_id=t.report_id
      and strpos(m.body,t.id::text)>0 and not exists(select 1 from jsonb_array_elements(t.evidence) with ordinality e(obj,i)
      where e.obj->>'tool' is distinct from t.plan[e.i::int] or e.obj->>'checked_at' is null or
      case e.obj->>'tool' when 'github' then coalesce(strpos(m.body,e.obj->'data'->>'sha'),0)=0
      when 'academia' then coalesce(strpos(m.body,(e.obj->'data'->>'courses')||' cursos y '||(e.obj->'data'->>'enrollments')||' matrículas'),0)=0
      when 'agenda' then coalesce(strpos(m.body,(e.obj->'data'->>'pending')||' pendientes, '||(e.obj->'data'->>'to_confirm')||' por confirmar, '||(e.obj->'data'->>'completed')||' realizadas'),0)=0
      else true end)));
 perform private.eli_v28_observe('Informes de tareas',n>0,n||' informes ausentes o incompatibles con sus evidencias en 24 h',
   'Comparar el informe con su evidencia original y comprobar si se vació el chat antes de reenviar.');
 select count(*) into n from private.whatseli_push_devices where pending>delivered and failures>0 and updated_at>now()-interval '90 days';
 perform private.eli_v28_observe('WhatsEli · avisos',n>0,n||' dispositivos con fallos y entregas pendientes',
   'Revisar suscripción y próximo intento. No forzar un reenvío duplicado.');
 select count(*) into n from private.eli_gift_notice_outbox where next_attempt<now()-interval '10 minutes';
 perform private.eli_v28_observe('Gift Card',n>0,n||' avisos vencidos hace más de 10 minutos',
   'Comprobar el despachador sin cambiar saldos ni emitir tarjetas.');
 select count(*) into n from public.courses c where c.published and not exists(select 1 from public.academy_modules m where m.course_id=c.id and m.published);
 perform private.eli_v28_observe('Academia',n>0,n||' cursos publicados sin módulos publicados',
    'Revisar el contenido y pedir permiso para cambiar la publicación.');
 select count(*) into n from private.eli_v27_tasks where actor=o and updated_at>now()-interval '1 hour' and last_error in ('permission','configuration');
 perform private.eli_v28_observe('Permisos y configuración',n>0,n||' tareas con error de acceso o configuración en la última hora',
   'Verificar identidad y permisos actuales. No conceder permisos automáticamente.');
 select count(*) into n from private.eli_admin_memory where owner_id=o and diagnostic_state='blocked' and archived_at is null and completed_at is null;
 perform private.eli_v28_observe('Diagnósticos bloqueados',n>0,n||' investigaciones bloqueadas',
   'Comprobar el código de error y autorizar solo un reintento transitorio por identificador.');
end $$;
revoke all on function private.eli_v28_scan(jsonb) from public,anon,authenticated;
-- Preserve the existing single BEFORE/AFTER trigger pair. Investigate on a confirmed change only.
create or replace function private.eli_control_notify_incident() returns trigger language plpgsql set search_path='' as $$
begin
 new.consecutive_failures:=case when new.healthy is false then least(coalesce(old.consecutive_failures,0)+1,6) else 0 end;
 return new;
end $$;
create or replace function private.eli_investigate_confirmed_incident() returns trigger language plpgsql set search_path='' as $$
declare rate boolean:=new.name='Blogger' and new.http_status=429;
begin
 if new.healthy is true then
  perform private.eli_v28_observe(new.name,false,format('HTTP %s en la sonda',new.http_status),'Mantener supervisión');
 elsif new.healthy is false and (rate or new.consecutive_failures>=2) then
  perform private.eli_v28_observe(new.name,true,
    format('HTTP %s · %s mediciones fallidas consecutivas. %s',coalesce(new.http_status::text,'sin respuesta'),new.consecutive_failures,
       case when rate then 'Blogger limitó la consulta del monitor. No demuestra una caída pública.' else 'Fallo en la sonda, causa interna sin verificar.' end),
    case when rate then 'Esperar la siguiente ventana. No repetir solicitudes inmediatas.' else 'Comparar acceso, última respuesta y estado de la conexión antes de intervenir.' end,
    not coalesce(rate,false),case when rate then 'Media' else 'Alta' end,
    case when rate then 'Pausa progresiva de la sonda, sin reintento inmediato' else 'Consulta de antecedentes y comprobación HTTP' end);
 end if;
 return new;
end $$;
do $change$
declare f text := pg_get_functiondef('private.eli_control_collect()'::regprocedure);
begin
 if strpos(f,$before$  requested bigint;$before$)=0 then raise exception 'Unexpected baseline: eli_control_collect'; end if;
 f:=replace(f,$before$  requested bigint;$before$,$after$  requested bigint;
  local_now timestamp:=now() at time zone 'America/Havana';
  snap jsonb; day_stats jsonb;$after$);
 if strpos(f,$before$  insert into private.eli_control_state$before$)=0 then raise exception 'Unexpected baseline: eli_control_collect'; end if;
 f:=replace(f,$before$  insert into private.eli_control_state$before$,$after$  begin
   snap:=private.eli_booking_evidence(local_now::date,local_now::date,local_now,true);
   if snap->'club_verified'='true'::jsonb then day_stats:=snap->'days'->(local_now::date::text); end if;
  exception when others then snap:=jsonb_build_object('club_verified',false,'sqlstate',sqlstate); end;
  insert into private.eli_control_state$after$);
 if strpos(f,$before$(select count(*) from public.estudio_reservas where fecha = (now() at time zone 'America/Havana')::date)$before$)=0 then raise exception 'Unexpected baseline: eli_control_collect'; end if;
 f:=replace(f,$before$(select count(*) from public.estudio_reservas where fecha = (now() at time zone 'America/Havana')::date)$before$,$after$day_stats->'reserved',
    'agenda_verified',day_stats is not null,'agenda_day',local_now::date,'agenda',day_stats,
    'academy_enrollments',(select count(*) from public.enrollments),
    'gift_cards',(select count(*) from eli_gift.cards),
    'gift_queue',(select count(*) from private.eli_gift_notice_outbox)$after$);
 if strpos(f,$before$    if probe.request_id is not null then$before$)=0 then raise exception 'Unexpected baseline: eli_control_collect'; end if;
 f:=replace(f,$before$    if probe.request_id is not null then$before$,$after$    if probe.name='Blogger' and probe.request_id is null and probe.http_status=429 and
       now()<probe.checked_at+make_interval(hours=>least(6,1<<least(3,greatest(0,probe.consecutive_failures-1)))) then continue; end if;
    if probe.request_id is not null then$after$);
 if strpos(f,$before$      where name=probe.name;$before$)=0 then raise exception 'Unexpected baseline: eli_control_collect'; end if;
 f:=replace(f,$before$      where name=probe.name;$before$,$after$      where name=probe.name;
      if probe.name='Blogger' and status=429 then
        update private.eli_control_probe set request_id=null where name=probe.name;
        continue;
      end if;$after$);
 if strpos(f,$before$  end loop;
end;$before$)=0 then raise exception 'Unexpected baseline: eli_control_collect'; end if;
 f:=replace(f,$before$  end loop;
end;$before$,$after$  end loop;
  perform private.eli_v28_scan(snap);
  if day_stats is not null then
   perform private.eli_send_private_notice(format('booking-soon:%s:%s:%s',a.id,a.fecha,a.hora),
     format('Cita próxima. %s · %s (hora de Cuba) · %s. Referencia %s.',a.fecha,to_char(a.hora,'HH24:MI'),a.servicio,left(a.id::text,8)))
    from jsonb_to_recordset(snap->'upcoming') a(id uuid,fecha date,hora time,servicio text)
    where not exists(select 1 from public.estudio_reservas l where l.id=a.id);
  end if;
end;$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('public.eli_control_read()'::regprocedure);
begin
 if strpos(f,$before$'administrator','Dairovis',$before$)=0 then raise exception 'Unexpected baseline: eli_control_read'; end if;
 f:=replace(f,$before$'administrator','Dairovis',$before$,$after$'administrator','Dairovis',
    'supervision',jsonb_build_object(
      'tasks',(select jsonb_build_object('active',count(*) filter(where status in ('queued','working')),
       'approval',count(*) filter(where status='approval'),'completed',count(*) filter(where status='completed' and report_id is not null),
       'failed',count(*) filter(where status='failed'))
       from private.eli_v27_tasks where actor=auth.uid()),
      'queue',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (
        select id,status,cursor,cardinality(plan) as stages,updated_at,last_error from private.eli_v27_tasks
        where actor=auth.uid() order by (status in ('working','approval','queued')) desc,updated_at desc limit 12)t),
      'active',(select count(*) from private.eli_admin_memory where owner_id=auth.uid() and incident_service like 'V28/%' and archived_at is null and completed_at is null),
      'resolved',(select count(*) from private.eli_admin_memory where owner_id=auth.uid() and incident_service like 'V28/%' and completed_at is not null and archived_at is null),
      'approval',(select count(*) from private.eli_admin_memory where owner_id=auth.uid() and incident_service like 'V28/%' and completed_at is null and archived_at is null and diagnostic_evidence->>'approval'='true'),
      'history',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (
        select request_id,substr(incident_service,5) as service,created_at,completed_at,diagnostic_checked_at as checked,diagnostic_evidence as evidence
        from private.eli_admin_memory where owner_id=auth.uid() and incident_service like 'V28/%' and archived_at is null
        order by (completed_at is null) desc,diagnostic_checked_at desc limit 30)t),
      'quota',(select jsonb_build_object('observed',observed_at,'requests',remaining_requests,'tokens',remaining_tokens)
          from private.eli_groq_quota where owner_id=auth.uid() order by observed_at desc limit 1)
    ),$after$);
 if strpos(f,$before$where failures > 0$before$)=0 then raise exception 'Unexpected baseline: eli_control_read'; end if;
 f:=replace(f,$before$where failures > 0$before$,$after$where pending>delivered and failures > 0$after$);
 if strpos(f,$before$'whatseli-agenda-checkin')$before$)=0 then raise exception 'Unexpected baseline: eli_control_read'; end if;
 f:=replace(f,$before$'whatseli-agenda-checkin')$before$,$after$'whatseli-agenda-checkin','eli-v27-tasks','eli-gift-card-private-notices','eli-private-whatseli-notices','eli-diagnostic-tasks')$after$);
 if strpos(f,$before$select name, checked_at, healthy$before$)=0 then raise exception 'Unexpected baseline: eli_control_read'; end if;
 f:=replace(f,$before$select name, checked_at, healthy$before$,$after$select name, checked_at, case when name='Blogger' and http_status=429 then
         checked_at+make_interval(hours=>least(6,1<<least(3,greatest(0,consecutive_failures-1)))) end as next_probe, healthy$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('private.eli_check_private_notices()'::regprocedure);
begin
 if strpos(f,$before$    select 'academy-empty',count(*),
      'Academia. Hay %s cursos publicados sin módulos publicados.'
    from public.courses c where c.published and not exists (
      select 1 from public.academy_modules m where m.course_id=c.id and m.published)
    union all
$before$)=0 then raise exception 'Unexpected baseline: eli_check_private_notices'; end if;
 f:=replace(f,$before$    select 'academy-empty',count(*),
      'Academia. Hay %s cursos publicados sin módulos publicados.'
    from public.courses c where c.published and not exists (
      select 1 from public.academy_modules m where m.course_id=c.id and m.published)
    union all
$before$,$after$$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('public.eli_agenda_work(date,uuid)'::regprocedure);
begin
 if strpos(f,$before$declare req$before$)=0 then raise exception 'Unexpected baseline: eli_agenda_work'; end if;
 f:=replace(f,$before$declare req$before$,$after$declare snap jsonb; req$after$);
 if strpos(f,$before$  return jsonb_build_object('fecha',day,$before$)=0 then raise exception 'Unexpected baseline: eli_agenda_work'; end if;
 f:=replace(f,$before$  return jsonb_build_object('fecha',day,$before$,$after$  snap:=private.eli_booking_evidence(day,day,now() at time zone 'America/Havana',true);
  if snap->'club_verified' is distinct from 'true'::jsonb then raise exception 'Agenda del Club sin verificar'; end if;
  return jsonb_build_object('fecha',day,'resumen',snap->'days'->(day::text),$after$);
 if strpos(f,$before$(select count(*) from private.whatseli_staff_agenda(day))$before$)=0 then raise exception 'Unexpected baseline: eli_agenda_work'; end if;
 f:=replace(f,$before$(select count(*) from private.whatseli_staff_agenda(day))$before$,$after$snap->'days'->(day::text)->'reserved'$after$);
 if strpos(f,$before$(select count(*) from private.whatseli_staff_agenda(day) a where a.realizada)$before$)=0 then raise exception 'Unexpected baseline: eli_agenda_work'; end if;
 f:=replace(f,$before$(select count(*) from private.whatseli_staff_agenda(day) a where a.realizada)$before$,$after$snap->'days'->(day::text)->'completed'$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('private.eli_booking_report_line(text,jsonb)'::regprocedure);
begin
 if strpos(f,$before$Canceladas: sin registro verificable.$before$)=0 then raise exception 'Unexpected baseline: eli_booking_report_line'; end if;
 f:=replace(f,$before$Canceladas: sin registro verificable.$before$,$after$Cancelaciones registradas para esa fecha: %s.$after$);
 if strpos(f,$before$p_day->>'to_confirm',$before$)=0 then raise exception 'Unexpected baseline: eli_booking_report_line'; end if;
 f:=replace(f,$before$p_day->>'to_confirm',$before$,$after$p_day->>'to_confirm',coalesce(p_day->>'cancelled','sin verificar'),$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('private.eli_run_diagnostic_tasks()'::regprocedure);
begin
 if strpos(f,$before$ for task in select owner_id$before$)=0 then raise exception 'Unexpected baseline: eli_run_diagnostic_tasks'; end if;
 f:=replace(f,$before$ for task in select owner_id$before$,$after$ -- The existing five-minute runner independently checks the last monitor heartbeat.
 begin
  declare last_ok timestamptz; enabled boolean;
  begin
   select measured_at into last_ok from private.eli_control_state where singleton;
   select active into enabled from cron.job where jobname='eli-control-monitor';
   if not coalesce(enabled,false) or last_ok is null or last_ok<now()-interval '40 minutes'
      or exists(select 1 from private.eli_admin_memory where incident_service='V28/Monitor de ELI' and completed_at is null and archived_at is null) then
    perform private.eli_v28_observe('Monitor de ELI',
      not coalesce(enabled,false) or last_ok is null or last_ok<now()-interval '40 minutes',
      format('Monitor %s. Última medición · %s',case when enabled then 'activo' else 'inactivo o ausente' end,coalesce(last_ok::text,'sin medición')),
      'Comprobar el último error. Para restablecer la supervisión confirma la acción en el Centro de Control.');
   end if;
  end;
 exception when others then raise warning 'Monitor heartbeat not verified (%)',sqlstate;
 end;
 for task in select owner_id$after$);
 execute f;
end $change$;

create trigger probe_state before update of checked_at on private.eli_control_probe for each row execute function private.eli_control_notify_incident();
create trigger probe_memory after update of checked_at on private.eli_control_probe for each row execute function private.eli_investigate_confirmed_incident();
create trigger probe_event after update of healthy on private.eli_control_probe for each row execute function private.eli_record_service_event();
do $qa$
declare
 o uuid:=auth.uid(); d date:=(now() at time zone 'America/Havana')::date; future date:=d+1;
 a jsonb; e jsonb; b uuid:=gen_random_uuid(); local_id uuid:=gen_random_uuid(); tid uuid:=gen_random_uuid(); j jsonb; old_lease uuid;
 person record; msg text; n int; result jsonb;
begin
 if extract(isodow from future)=1 then future:=future+1;end if;
 assert not exists(select 1 from club.eli_cancel_history);
 insert into club.public_booking_requests(id,requested_date,requested_time,service,price,created_at)
 values(b,future,'10:00','Salon|Service',1500,now());
 insert into public.estudio_reservas(id,fecha,hora,total,creado_en) values(local_id,future,'10:00',1425,now());
 insert into private.whatseli_club_requests(id,eli_reservation_id,requested_date,imported_at) values(b,local_id,future,now());
 insert into public.estudio_reservas(id,fecha,hora,total,creado_en) values(gen_random_uuid(),future,'11:00',1000,now());
 a:=private.eli_booking_evidence(future,future,now() at time zone 'America/Havana',true);
 e:=a->'days'->(future::text);
 assert (a->>'club_verified')::boolean and e->>'reserved'='2' and e->>'confirmed'='2' and e->>'conflicts'='0', 'dedup';
 assert jsonb_array_length(e->'available')=7 and not(e->'available' ?| array['10:00','11:00']), 'slots';
 insert into public.estudio_reservas(id,fecha,hora,total,creado_en) values(gen_random_uuid(),future,'11:00',1000,now());
 a:=private.eli_booking_evidence(future,future,now() at time zone 'America/Havana',true);
 assert a->'days'->(future::text)->>'conflicts'='1';
 delete from public.estudio_reservas where id=(select id from public.estudio_reservas where hora='11:00' order by id limit 1);
 assert public.club_available_booking_times(future+8-extract(isodow from future)::int)='[]'::jsonb;
 insert into public.whatseli_service_receipts(reservation_id,amount_cup,recorded_at) values(local_id,1425,now());
 e:=private.eli_booking_evidence(future,future,now() at time zone 'America/Havana',true)->'days'->(future::text);
 assert e->>'completed'='1' and e->>'pending'='1';
 delete from club.public_booking_requests where id=b;
 delete from public.estudio_reservas where id=local_id;
 assert (select count(*)=1 from club.eli_cancel_history);
 a:=private.eli_booking_evidence(future,future,now() at time zone 'America/Havana',true);
 assert a->'cancellations'->(future::text)->>'scheduled'='2','two real cancellations after cross-source dedup';
 insert into club.public_booking_requests(id,requested_date,requested_time,price,created_at) values(gen_random_uuid(),future,'14:00',1100,now());
 foreach n in array array[15,20] loop
   assert private.whatseli_send_staff_reminders((future+make_time(n,0,0)) at time zone 'America/Havana')=1;
   assert private.whatseli_send_staff_reminders((future+make_time(n,0,0)) at time zone 'America/Havana')=0;
 end loop;
 assert (select count(*)=2 from public.whatseli_messages where body like '%2 programadas%' and user_id=o),'combined reminders';
 perform set_config('qa.club','off',true);
 assert private.whatseli_send_staff_reminders((future+time '09:00') at time zone 'America/Havana')=1;
 assert exists(select 1 from public.whatseli_messages where body like '%Agenda incompleta%');
 perform set_config('qa.club','on',true);
 raise notice 'PASS calendar, Monday, overlap, cancellation, reminders at 15 and 20, partial data';
 insert into private.whatseli_push_devices(pending,delivered,failures,updated_at) values(8,8,2,now());
 assert private.eli_investigate_plan('delivery')->'resultados'->>'Dispositivos push pendientes y ya elegibles'='0';
 assert public.eli_control_read()->'metrics'->>'push_devices_with_failures'='0';
 insert into private.eli_control_probe(name,url,request_id,requested_at,healthy,consecutive_failures) values('Blogger','fixture',88,now(),true,0);
 insert into net._http_response(id,created,status_code) values(88,now(),429);
 perform private.eli_control_collect();
 perform private.eli_control_collect();
 assert (select request_id is null and consecutive_failures=1 from private.eli_control_probe where name='Blogger');
 assert (select count(*)=1 from private.eli_admin_memory where incident_service='V28/Blogger');
 assert (select count(*)=1 from public.whatseli_messages where body like '%HTTP 429%');
 update private.eli_control_probe set checked_at=now(),healthy=true,http_status=200 where name='Blogger';
 assert exists(select 1 from private.eli_admin_memory where incident_service='V28/Blogger' and completed_at is not null);
 update private.eli_control_probe set checked_at=now(),healthy=false,http_status=429 where name='Blogger';
 assert exists(select 1 from private.eli_admin_memory where incident_service='V28/Blogger' and diagnostic_evidence->>'prior'='1' and diagnostic_evidence->>'prior_result' is not null);
 assert (select count(*)=1 from public.whatseli_messages where body like '%HTTP 429%');
 raise notice 'PASS autonomous scan, history, HTTP 429 wait, recurrence, duplicate suppression, push counters';
 update private.eli_control_state set measured_at=now()-interval '51 minutes';
 perform private.eli_run_diagnostic_tasks();
 perform private.eli_run_diagnostic_tasks();
 assert exists(select 1 from private.eli_admin_memory where incident_service='V28/Monitor de ELI' and completed_at is null);
 assert (select count(*)=1 from public.whatseli_messages where body like '%Monitor de ELI%');
 perform private.eli_control_collect();
 perform private.eli_run_diagnostic_tasks();
 assert exists(select 1 from private.eli_admin_memory where incident_service='V28/Monitor de ELI' and completed_at is not null);
 raise notice 'PASS independent heartbeat, one warning, subsequent resolution';
 update cron.job set active=false where jobname='whatseli-push-dispatch';
 perform private.eli_control_collect();
 assert exists(select 1 from public.whatseli_messages where user_id=o and body like '%whatseli-push-dispatch%' and body like '%autorización%');
 assert not (select active from cron.job where jobname='whatseli-push-dispatch');
 assert (public.eli_control_read()->'supervision'->>'approval')::int>0;
 begin
  perform public.eli_operational_repair('grant_admin');
  raise exception 'forbidden action accepted';
 exception when invalid_parameter_value then null;end;
 insert into private.eli_admin_memory(owner_id,request_id,note,kind,diagnostic_state,diagnostic_evidence)
 values(o,tid,'Controlled transient','task','blocked','{"sqlstate":"40001"}');
 assert public.eli_operational_repair('retry_diagnostic',tid)->>'estado'='reencolada';
 assert public.eli_operational_repair('retry_diagnostic',tid)->>'estado'='no_reintentable';
 assert exists(select 1 from private.eli_admin_memory where request_id=tid and diagnostic_retries=1 and diagnostic_state='queued');
 raise notice 'PASS explicit retry exactly once and audit';
 for person in select id from auth.users where id<>o loop
  perform set_config('qa.actor',person.id::text,true);
  begin perform public.eli_control_read(); raise exception 'dashboard leak'; exception when insufficient_privilege then null; end;
  begin perform public.eli_operational_repair('resume_push'); raise exception 'repair leak'; exception when insufficient_privilege then null; end;
  begin perform public.eli_v27_chat(person.id,'enqueue',tid,'academia',true); raise exception 'task leak'; exception when insufficient_privilege then null; end;
 end loop;
 perform set_config('qa.actor',o::text,true);
 assert not exists(select 1 from public.whatseli_messages where user_id<>o);
 raise notice 'PASS restricted action, rejection, admin, representative and client isolation';
 perform public.eli_v27_chat(o,'enqueue',tid,'academia y github',true);
 j:=public.eli_v27_worker('claim');
 perform public.eli_v27_worker('plan',tid,(j->>'lease')::uuid,'["academia","github"]');
 j:=public.eli_v27_worker('claim');
 e:=public.eli_v27_worker('internal',tid,(j->>'lease')::uuid);
 perform public.eli_v27_worker('evidence',tid,(j->>'lease')::uuid,e);
 j:=public.eli_v27_worker('claim');old_lease:=(j->>'lease')::uuid;
 update private.eli_v27_tasks set lease_until=now()-interval '4 minutes' where id=tid;
 perform private.eli_control_collect();
 assert exists(select 1 from private.eli_v27_tasks where id=tid and status='queued' and cursor=1 and attempts=1);
 assert exists(select 1 from private.eli_control_audit where action like '%'||tid::text||'%');
 j:=public.eli_v27_worker('claim');
 assert j->'evidence'->0->'data'=e and j->>'attempts'='2';
 assert public.eli_v27_worker('evidence',tid,old_lease,'{}') is null;
 perform public.eli_v27_worker('evidence',tid,(j->>'lease')::uuid,jsonb_build_object('sha',repeat('a',40),'ref','refs/heads/main'));
 j:=public.eli_v27_worker('claim');
 msg:='Informe '||tid||' · 0 cursos y 0 matrículas · '||repeat('a',40);
 result:=public.eli_v27_worker('report',tid,(j->>'lease')::uuid,to_jsonb(msg));
 assert result->>'status'='completed' and exists(select 1 from public.whatseli_messages where user_id=o and body=msg);
 perform private.eli_control_collect();
 assert not exists(select 1 from private.eli_admin_memory where incident_service='V28/Informes de tareas' and completed_at is null);
 update public.whatseli_messages set body='incomplete' where body=msg;
 perform private.eli_control_collect();
 assert exists(select 1 from private.eli_admin_memory where incident_service='V28/Informes de tareas' and completed_at is null);
 raise notice 'PASS expired lease, bounded recovery, stale worker rejected, continuation without UI, incomplete report detected';
end $qa$;
rollback;
select 1 / case when to_regclass('private.eli_v27_tasks') is null then 1 else 0 end as rollback_confirmed;
