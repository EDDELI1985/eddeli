set local lock_timeout='3s';

create table private.eli_retired_push_subscriptions (
  like private.whatseli_push_devices including defaults,
  retired_at timestamptz not null default now()
);
create table private.eli_private_notice_checks (
  owner_id uuid not null,
  category text not null,
  affected bigint not null,
  primary key (owner_id, category)
);
alter table private.eli_retired_push_subscriptions enable row level security;
alter table private.eli_private_notice_checks enable row level security;
revoke all on private.eli_retired_push_subscriptions, private.eli_private_notice_checks from public, anon, authenticated;

create function private.eli_send_private_notice(event_key text, message_body text)
returns boolean language sql set search_path = '' as $$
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
$$;

create function private.eli_notice_reservation()
returns trigger language plpgsql security definer set search_path = '' as $$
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
$$;

create function private.eli_notice_operation()
returns trigger language plpgsql set search_path = '' as $$
declare
  owner uuid := private.eli_owner_id();
  label text;
begin
  if tg_table_name = 'eli_control_audit' then
    if new.actor is distinct from owner then return null; end if;
    label := case
      when new.action = 'Supervisión restablecida' then 'Reparación realizada. ELI restableció el monitor de EDDELI.'
      when new.action like 'Despacho push: tarea detenida con pendientes elegibles; reactivación verificada%' then
        'Reparación realizada. ELI reactivó el envío de avisos de WhatsEli. La recepción aún debe comprobarse.'
      when new.action like 'Diagnóstico reencolado por fallo transitorio:%' then
        'Tarea pendiente. ELI programó un reintento autorizado de diagnóstico.'
    end;
    if label is not null then
      perform private.eli_send_private_notice('repair:' || new.id, label);
    end if;
  else
    if new.owner_id is distinct from owner or new.state not in ('complete','failed') then return null; end if;
    if tg_op = 'UPDATE' and old.state = new.state then return null; end if;
    if exists (select 1 from private.eli_admin_memory m
      where m.owner_id = new.owner_id and m.request_id = new.id and m.incident_service is not null) then
      return null;
    end if;
    label := case new.state when 'complete' then 'Tarea completada' else 'Tarea pendiente de revisión' end;
    perform private.eli_send_private_notice('operation:' || new.id || ':' || new.state,
      format('%s. %s. Referencia %s.',label,left(new.objective,240),new.id));
  end if;
  return null;
end
$$;

create function private.eli_check_private_notices()
returns void language plpgsql set search_path = '' as $$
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
$$;

revoke all on function private.eli_send_private_notice(text,text), private.eli_notice_reservation(),
  private.eli_notice_operation(), private.eli_check_private_notices() from public, anon, authenticated;

create trigger eli_notice_reservation_change after insert or update of fecha,hora,servicio or delete
on public.estudio_reservas for each row execute function private.eli_notice_reservation();
create trigger eli_notice_operation_result after insert or update of state
on private.eli_operation_task for each row execute function private.eli_notice_operation();
create trigger eli_notice_verified_repair after insert
on private.eli_control_audit for each row execute function private.eli_notice_operation();

select cron.schedule('eli-private-whatseli-notices','*/5 * * * *',
  'select private.eli_check_private_notices()');
