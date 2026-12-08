-- Isolated PostgreSQL fixtures for initiative. No connection to EDDELI or push providers.
create schema private;
create schema auth;
create role anon;
create role authenticated;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create table public.profiles(id uuid primary key,role text,approval_status text);
create table public.whatseli_contacts(user_id uuid primary key);
create table public.whatseli_messages(
 id bigint generated always as identity primary key,
 user_id uuid,request_id uuid,sender text,body text,created_at timestamptz default now(),
 unique(user_id,request_id,sender)
);
insert into auth.users values ('00000000-0000-4000-8000-000000000014','beautyelistudio@gmail.com',now());
insert into public.profiles select id,'admin','approved' from auth.users;
insert into public.whatseli_contacts select id from auth.users;
create function private.eli_owner_id() returns uuid language sql stable set search_path='' as
 'select id from auth.users where email=''beautyelistudio@gmail.com''';
create table public.estudio_servicios(id text primary key,categoria text,servicio text,precio numeric);
insert into public.estudio_servicios values('qa-service','Pruebas','Servicio ficticio',1);
create table public.estudio_reservas(id uuid primary key,titular uuid,servicio_id text,nombre text,telefono text,
 fecha date,hora time,categoria text,servicio text,precio numeric,descuento numeric,total numeric);
CREATE OR REPLACE FUNCTION public.estudio_preparar_reserva()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if (new.fecha + new.hora) at time zone 'America/Havana' <= now() then
    raise exception 'Selecciona un horario futuro.' using errcode = '22023';
  end if;
  select s.categoria, s.servicio, s.precio into new.categoria, new.servicio, new.precio
    from public.estudio_servicios s where s.id = new.servicio_id;
  if not found then
    raise exception 'El servicio no está disponible.' using errcode = '22023';
  end if;
  new.nombre := btrim(new.nombre);
  new.telefono := btrim(new.telefono);
  return new;
end;
$function$;
create trigger estudio_preparar_reserva before insert on public.estudio_reservas for each row execute function public.estudio_preparar_reserva();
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

create trigger eli_notice_reservation_change after insert or delete or update of fecha,hora,servicio on public.estudio_reservas for each row execute function private.eli_notice_reservation();

create table private.whatseli_club_requests(id uuid primary key,name text,phone text,service text,requested_date date,
 requested_time time,price integer,created_at timestamptz,imported_at timestamptz);
create table public.courses(id uuid primary key,title text,slug text,published boolean);
create table public.academy_modules(course_id uuid,published boolean);
create table public.enrollments(status text,enrolled_at timestamptz);
create table private.whatseli_agenda_checkin_log(user_id uuid,slot timestamptz,expired_at timestamptz,reply_message_id bigint);
create table private.whatseli_push_devices(endpoint text,user_id uuid,session_id uuid,updated_at timestamptz,pending integer,delivered integer,
 next_attempt timestamptz,failures integer,last_sent timestamptz,p256dh text,auth_secret text);
create table private.eli_retired_push_subscriptions (like private.whatseli_push_devices);
create function private.whatseli_push_session_active(uuid,uuid) returns boolean language sql as 'select false';
create table private.eli_private_notice_checks(owner_id uuid,category text,affected bigint,primary key(owner_id,category));
create table private.eli_admin_memory(owner_id uuid,request_id uuid,note text,kind text,created_at timestamptz default now(),
 archived_at timestamptz,completed_at timestamptz,diagnostic_state text,diagnostic_plan text,diagnostic_evidence jsonb,diagnostic_checked_at timestamptz,
 incident_service text,incident_start timestamptz,diagnostic_retries integer not null default 0,
 primary key(owner_id,request_id),unique(incident_service,incident_start));
create table private.eli_operation_task(owner_id uuid,id uuid,objective text,plan text[],step integer,state text,evidence jsonb,
 updated_at timestamptz default now(),primary key(owner_id,id));
CREATE OR REPLACE FUNCTION private.eli_share_monitor_evidence()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.incident_service is null or new.diagnostic_state not in ('verified','blocked')
   or new.diagnostic_state is not distinct from old.diagnostic_state then return new; end if;
 insert into private.eli_operation_task(owner_id,id,objective,plan,step,state,evidence)
 values(new.owner_id,new.request_id,left(new.note,700),array['incidents'],
  case when new.diagnostic_state='verified' then 2 else 1 end,
  case when new.diagnostic_state='verified' then 'complete' else 'failed' end,
  jsonb_build_array(jsonb_build_object('herramienta','incidents','fecha',new.diagnostic_checked_at,
   'estado',case when new.diagnostic_state='verified' then 'verificada' else 'failed' end,
   'resultado',new.diagnostic_evidence,'codigo',new.diagnostic_evidence->>'sqlstate')))
 on conflict (owner_id,id) do nothing;
 return new;
exception when others then
 raise warning 'No se pudo vincular el informe operativo (SQLSTATE %)',sqlstate;
 return new;
end $function$;

create trigger eli_share_monitor_evidence after update of diagnostic_state on private.eli_admin_memory for each row execute function private.eli_share_monitor_evidence();

create table private.eli_control_probe(name text primary key,url text,healthy boolean,checked_at timestamptz,incident_since timestamptz,
 http_status integer,consecutive_failures integer);
CREATE OR REPLACE FUNCTION private.eli_control_notify_incident()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  owner_id uuid;
  request uuid;
begin
  if new.healthy is distinct from false then
    new.consecutive_failures := 0;
    return new;
  end if;
  new.consecutive_failures := least(old.consecutive_failures + 1, 2);
  if old.consecutive_failures <> 1 then return new; end if;
  select u.id into owner_id
  from auth.users u join public.profiles p on p.id=u.id
  where lower(u.email)='beautyelistudio@gmail.com' and u.email_confirmed_at is not null
    and p.role='admin' and p.approval_status='approved';
  if owner_id is null then return new; end if;
  request := gen_random_uuid();
  begin
    insert into public.whatseli_messages(user_id,request_id,sender,body)
    values (owner_id, request,'eli',
      format('Alerta del Centro de Control: %s lleva dos comprobaciones consecutivas con incidencia. Revisa el Centro de Control en la Agenda ELI.',new.name));
  exception when others then
    raise warning 'No se pudo registrar la alerta del Centro de Control (SQLSTATE %)',sqlstate;
    new.consecutive_failures := 1;
  end;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.eli_investigate_confirmed_incident()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare owner uuid;
begin
 if new.healthy is distinct from false or new.consecutive_failures<2 or coalesce(old.consecutive_failures,0)>=2
    or new.incident_since is null or (new.name='Club ELI · API' and new.http_status=401) then return new; end if;
 owner:=private.eli_owner_id();
 if owner is null then return new; end if;
 begin
  insert into private.eli_admin_memory(owner_id,request_id,note,kind,diagnostic_state,incident_service,incident_start)
  values(owner,gen_random_uuid(),'Investigar fallo de sonda confirmado: '||new.name,'task','queued',new.name,new.incident_since)
  on conflict do nothing;
 exception when others then
  raise warning 'No se pudo encolar la investigación automática (SQLSTATE %)',sqlstate;
 end;
 return new;
end $function$;

create trigger eli_control_notify_incident before update of checked_at on private.eli_control_probe for each row execute function private.eli_control_notify_incident();
create trigger eli_investigate_confirmed_incident after update of checked_at on private.eli_control_probe for each row execute function private.eli_investigate_confirmed_incident();
create function private.eli_dispatch_daily_report() returns void language plpgsql as 'begin return; end';
create function private.eli_diagnostic_snapshot() returns jsonb language sql stable as $$
 select jsonb_build_object('consultado',now(),'servicios',jsonb_agg(jsonb_build_object('nombre',name,'http',http_status,
 'estado',case when healthy=false and consecutive_failures>=2 then 'fallo_de_sonda_confirmado' else 'normal_en_sonda' end)))
 from private.eli_control_probe
$$;
