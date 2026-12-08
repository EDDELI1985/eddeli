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
         where c.enabled and lower(u.email)='eliannealmenares9@gmail.com')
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
