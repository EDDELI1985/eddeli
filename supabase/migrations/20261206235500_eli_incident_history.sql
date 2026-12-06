create table private.eli_service_events (
 id bigint generated always as identity primary key,
 service text not null,
 occurred_at timestamptz not null default now(),
 state text not null check (state in ('incident','recovered')),
 http_status integer
);
alter table private.eli_service_events enable row level security;
revoke all on private.eli_service_events from public,anon,authenticated;
create function private.eli_record_service_event() returns trigger language plpgsql set search_path='' as $$
begin
 if new.healthy is distinct from old.healthy and (new.healthy is false or old.healthy is false and new.healthy is true) then
  insert into private.eli_service_events(service,state,http_status) values(new.name,case when new.healthy then 'recovered' else 'incident' end,new.http_status);
 end if;
 return new;
end $$;
revoke all on function private.eli_record_service_event() from public,anon,authenticated;
create trigger eli_record_service_event after update of healthy on private.eli_control_probe
for each row execute function private.eli_record_service_event();
create function public.eli_incident_report() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 return jsonb_build_object('events',coalesce((select jsonb_agg(to_jsonb(e)) from (select service,occurred_at,state,http_status from private.eli_service_events order by id desc limit 8)e),'[]'),
 'cron_failures',coalesce((select jsonb_agg(to_jsonb(f)) from (
 select j.jobname,r.start_time from cron.job_run_details r join cron.job j using(jobid)
 where j.jobname in ('eli-control-monitor','whatseli-agenda-checkin','whatseli-staff-reminders','whatseli-push-dispatch')
 and r.status='failed' and r.start_time>=now()-interval '24 hours' order by r.runid desc limit 8) f),'[]'));
end $$;
revoke all on function public.eli_incident_report() from public,anon,authenticated;
grant execute on function public.eli_incident_report() to authenticated;