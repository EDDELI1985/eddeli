create or replace function public.eli_control_restore_monitor() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  monitor record;
begin
  if not private.eli_control_is_owner() then
    raise exception 'Acceso reservado a la administradora general' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(60173821);
  select jobid,active,schedule,command into monitor from cron.job
  where jobname='eli-control-monitor' and username=current_user;
  if not found then
    perform cron.schedule('eli-control-monitor','*/15 * * * *','select private.eli_control_collect()');
  elsif monitor.active and monitor.schedule='*/15 * * * *' and monitor.command='select private.eli_control_collect()' then
    return false;
  else
    perform cron.alter_job(monitor.jobid, schedule=>'*/15 * * * *',
      command=>'select private.eli_control_collect()', active=>true);
  end if;
  insert into private.eli_control_audit(actor, action) values (auth.uid(),'Supervisión restablecida');
  return true;
end;
$$;