-- Keep the HTTP client in an unexposed schema without client role access.

-- EDDELI's existing agenda treats a deleted reservation as cancelled. Record future
-- cancellations without keeping customer details or treating past deletions as zero.
create table private.eli_agenda_cancellations (
  booking_id uuid primary key,
  appointment_day date not null,
  created_at timestamptz not null,
  source_was_club boolean not null,
  cancelled_at timestamptz not null default now()
);
alter table private.eli_agenda_cancellations enable row level security;
revoke all on private.eli_agenda_cancellations from public,anon,authenticated;

create function private.eli_capture_agenda_cancellation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.eli_agenda_cancellations(booking_id,appointment_day,created_at,source_was_club)
  values(old.id,old.fecha,old.creado_en,
    exists(select 1 from private.whatseli_club_requests b where b.eli_reservation_id=old.id))
  on conflict (booking_id) do update set appointment_day=excluded.appointment_day,
    created_at=excluded.created_at,source_was_club=excluded.source_was_club,cancelled_at=excluded.cancelled_at;
  return old;
end
$$;
revoke all on function private.eli_capture_agenda_cancellation() from public,anon,authenticated;
create trigger eli_capture_agenda_cancellation after delete on public.estudio_reservas
for each row execute function private.eli_capture_agenda_cancellation();

create function private.eli_booking_evidence(p_from date, p_to date, p_now timestamp, p_owner_details boolean)
returns jsonb language plpgsql set search_path = '' as $$
declare
  bridge_key text;
  gateway_key text;
  response eli_booking_http.http_response;
  snapshot jsonb;
  club_verified boolean := true;
  result jsonb;
begin
  if p_from is null or p_to is null or p_to - p_from not between 0 and 3 then
    raise invalid_parameter_value;
  end if;
  begin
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
      jsonb_build_object('p_from',p_from,'p_to',p_to,'p_owner_details',p_owner_details)::text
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
$$;
revoke all on function private.eli_booking_evidence(date,date,timestamp,boolean) from public,anon,authenticated;


create or replace function private.eli_booking_summary(p_from date, p_to date, p_now timestamp)
returns jsonb language sql set search_path = '' as $$
  select private.eli_booking_evidence(p_from,p_to,p_now,false)
$$;
revoke all on function private.eli_booking_summary(date,date,timestamp) from public,anon,authenticated;

create function public.eli_chat_operational_read(p_domain text, p_from date, p_to date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
begin
  if auth.uid() is null or auth.uid() is distinct from private.eli_owner_id() then
    raise insufficient_privilege;
  end if;
  if p_from is null or p_to is null or p_to-p_from not between 0 and 3 then
    raise invalid_parameter_value;
  end if;
  case p_domain
    when 'agenda' then
      result := private.eli_booking_evidence(p_from,p_to,now() at time zone 'America/Havana',true)
        - 'membership';
    when 'club' then
      result := private.eli_booking_evidence(p_from,p_to,now() at time zone 'America/Havana',true)
        -> 'membership';
    when 'gift_cards' then
      with requested as materialized (
        select r.id,r.holder,r.design,r.amount,r.created_at,(c.request_id is not null) as issued
        from eli_gift.requests r left join eli_gift.cards c on c.request_id=r.id
        where r.created_at >= p_from::timestamp at time zone 'America/Havana'
          and r.created_at < (p_to+1)::timestamp at time zone 'America/Havana'
      )
      select jsonb_build_object('count',(select count(*) from requested),
        'items',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at,r.id)
          from (select * from requested order by created_at,id limit 20) r),'[]'::jsonb))
      into result;
    when 'academia' then
      select jsonb_build_object(
        'students',(select count(*) from public.profiles where role='student'),
        'approved',(select count(*) from public.profiles where role='student' and approval_status='approved'),
        'courses',(select count(*) from public.courses),
        'published',(select count(*) from public.courses where published),
        'approved_enrollments',(select count(*) from public.enrollments where status='approved'),
        'certificates',(select count(*) from public.certificates))
      into result;
    when 'servicios' then
      select jsonb_build_object('count',count(*),
        'items',coalesce(jsonb_agg(jsonb_build_object('category',categoria,'name',servicio,'price',precio)
          order by orden,id),'[]'::jsonb))
      into result from public.estudio_servicios;
    else raise invalid_parameter_value;
  end case;
  return jsonb_build_object('domain',p_domain,'from',p_from,'to',p_to,'data',result);
end
$$;
revoke all on function public.eli_chat_operational_read(text,date,date) from public,anon,authenticated;
grant execute on function public.eli_chat_operational_read(text,date,date) to authenticated;

create or replace function public.eli_v21_audit(p_actor uuid, p_request uuid, p_action text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.role() is distinct from 'service_role' then raise insufficient_privilege; end if;
  if p_actor is null or p_request is null or p_action is null
     or p_action !~ '^(memoria|investigacion|consulta|reparacion|razonamiento):(respondida|error|limitada|verificada|parcial|sin_evidencia)$' then
    raise invalid_parameter_value;
  end if;
  insert into private.eli_control_audit(actor,request_id,action)
  values(p_actor,p_request,p_action) on conflict do nothing;
  return true;
end
$$;
