create table private.eli_control_state (
  singleton boolean primary key default true check (singleton),
  measured_at timestamptz not null default now(),
  metrics jsonb not null default '{}'
);
create table private.eli_control_probe (
  name text primary key,
  url text not null,
  request_id bigint,
  requested_at timestamptz,
  checked_at timestamptz,
  healthy boolean,
  http_status integer,
  incident_since timestamptz,
  recovered_at timestamptz,
  detail text
);
create table private.eli_control_audit (
  id bigint generated always as identity primary key,
  actor uuid not null,
  happened_at timestamptz not null default now(),
  action text not null
);
alter table private.eli_control_state enable row level security;
alter table private.eli_control_probe enable row level security;
alter table private.eli_control_audit enable row level security;
revoke all on private.eli_control_state, private.eli_control_probe, private.eli_control_audit from public, anon, authenticated;

insert into private.eli_control_probe(name,url) values
 ('EDDELI','https://eddeli1985.github.io/eddeli/'),
 ('WhatsEli','https://eddeli1985.github.io/eddeli/whatseli/'),
 ('Blogger','https://elibeautystudio.blogspot.com/'),
 ('GitHub','https://api.github.com/repos/EDDELI1985/eddeli/commits/main'),
 ('Club ELI · API','https://zhqgtbbcnycsieqzbpro.supabase.co/auth/v1/health');

create function private.eli_control_is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.eddeli_is_admin() and exists (
    select 1 from auth.users u
    where u.id = auth.uid() and lower(u.email) = 'beautyelistudio@gmail.com'
      and u.email_confirmed_at is not null
  );
$$;

create function private.eli_control_collect() returns void
language plpgsql set search_path = '' as $$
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
    'elianne_checkins_24h', (select count(*) from private.whatseli_agenda_checkin_log l join auth.users u on u.id=l.user_id where lower(u.email)='eliannealmenares9@gmail.com' and l.slot >= now() - interval '24 hours'),
    'elianne_checkins_answered_24h', (select count(*) from private.whatseli_agenda_checkin_log l join auth.users u on u.id=l.user_id where lower(u.email)='eliannealmenares9@gmail.com' and l.slot >= now() - interval '24 hours' and l.reply_message_id is not null)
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
$$;

create function public.eli_control_read() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.eli_control_is_owner() then
    raise exception 'Acceso reservado a la administradora general' using errcode='42501';
  end if;
  return jsonb_build_object(
    'administrator','Dairovis',
    'measured_at',(select measured_at from private.eli_control_state),
    'metrics',(select metrics from private.eli_control_state),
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
$$;

create function public.eli_control_restore_monitor() returns boolean
language plpgsql security definer set search_path = '' as $$
declare changed boolean;
begin
  if not private.eli_control_is_owner() then
    raise exception 'Acceso reservado a la administradora general' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(60173821);
  select not exists (
    select 1 from cron.job
    where jobname='eli-control-monitor' and username=current_user and active
      and schedule='*/15 * * * *' and command='select private.eli_control_collect()'
  ) into changed;
  if changed then
    perform cron.schedule('eli-control-monitor','*/15 * * * *','select private.eli_control_collect()');
    insert into private.eli_control_audit(actor, action) values (auth.uid(),'Supervisión restablecida');
  end if;
  return changed;
end;
$$;

revoke all on function private.eli_control_is_owner(), private.eli_control_collect(), public.eli_control_read(), public.eli_control_restore_monitor()
from public, anon, authenticated;
grant execute on function public.eli_control_read(), public.eli_control_restore_monitor() to authenticated;

select private.eli_control_collect();
select cron.schedule('eli-control-monitor','*/15 * * * *','select private.eli_control_collect()');
