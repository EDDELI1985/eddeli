create extension if not exists pg_cron;
create schema if not exists private;
create function private.eli_control_is_owner() returns boolean language sql stable set search_path='' as
'select coalesce(auth.jwt()->''app_metadata''->>''v25_fixture_role'' = ''owner'', false)';
create function private.whatseli_can_manage_agenda() returns boolean language sql stable set search_path='' as
'select coalesce(auth.jwt()->''app_metadata''->>''v25_fixture_role'' = ''representative'', false)';
create view private.whatseli_agenda_checkin_config as
select id as user_id from auth.users where raw_app_meta_data->>'v25_fixture_role'='representative';
create table private.eli_control_audit(actor uuid,request_id uuid,action text);
create table private.whatseli_push_devices(pending int,updated_at timestamptz,next_attempt timestamptz);
insert into private.whatseli_push_devices values(1,now(),null);
create table private.eli_admin_memory(owner_id uuid, request_id uuid, note text, incident_service text,
 diagnostic_state text, diagnostic_evidence jsonb, diagnostic_retries int default 0,
 diagnostic_checked_at timestamptz, archived_at timestamptz, completed_at timestamptz,
 primary key(owner_id,request_id));
create function private.eli_control_collect() returns void language sql as 'select pg_sleep(0)';
create function public.eli_control_read() returns jsonb language sql stable as $$
 select jsonb_build_object('measured_at',now(),'services','[]'::jsonb,'jobs',
 (select coalesce(jsonb_agg(jsonb_build_object('active',active)),'[]'::jsonb) from cron.job where jobname='eli-control-monitor'))
$$;
create function private.whatseli_staff_agenda(p_date date)
returns table(id uuid,fecha date,hora time,nombre text,servicio text,total numeric,realizada boolean,cobrado numeric)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.whatseli_can_manage_agenda() then raise insufficient_privilege; end if;
 return query select auth.uid(),p_date,'10:00'::time,'Perfil ficticio'::text,'Servicio ficticio'::text,0::numeric,false,0::numeric;
end $$;
grant usage on schema private to authenticated;
grant execute on function private.whatseli_staff_agenda(date) to authenticated;
create table public.estudio_servicios(id int, servicio text, precio numeric, orden int);
insert into public.estudio_servicios values (1,'Servicio ficticio',0,1);
create table public.enrollments(student_id uuid,status text, primary key(student_id,status));
create function private.seed_release_fixture() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.raw_app_meta_data->>'v25_fixture_role'='owner' then
 insert into private.eli_admin_memory(owner_id,request_id,note,diagnostic_state,diagnostic_evidence)
 values(new.id,'90000000-0000-4000-8000-000000000001','Caso ficticio','blocked','{"sqlstate":"40001"}') on conflict do nothing;
 elsif new.raw_app_meta_data->>'v25_fixture_role'='client' then
 insert into public.enrollments values(new.id,'approved') on conflict do nothing;
 elsif new.raw_app_meta_data->>'v25_fixture_role'='representative' then
 insert into public.enrollments values(new.id,'approved'),(new.id,'pending') on conflict do nothing;
 end if;
 return new;
end $$;
create trigger eli_release_fixture after insert or update of raw_app_meta_data on auth.users for each row execute function private.seed_release_fixture();
select cron.schedule('whatseli-push-dispatch','0 0 1 1 *','select 1');
select cron.alter_job(jobid,active=>false) from cron.job where jobname='whatseli-push-dispatch';
select cron.schedule('eli-control-monitor','0 0 1 1 *','select 1');
select cron.alter_job(jobid,active=>false) from cron.job where jobname='eli-control-monitor';

CREATE OR REPLACE FUNCTION public.eli_control_restore_monitor()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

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
  select count(*) into pending from private.whatseli_push_devices
   where whatseli_push_devices.pending>0 and updated_at>now()-interval '90 days' and coalesce(next_attempt,now())<=now();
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

CREATE OR REPLACE FUNCTION public.whatseli_agenda_day(p_date date)
 RETURNS TABLE(id uuid, fecha date, hora time without time zone, nombre text, servicio text, total numeric, realizada boolean, cobrado numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$select * from private.whatseli_staff_agenda(p_date)$function$;

revoke all on function public.eli_operational_repair(text,uuid),public.eli_control_restore_monitor(),public.whatseli_agenda_day(date) from public,anon;
grant execute on function public.eli_operational_repair(text,uuid),public.eli_control_restore_monitor(),public.whatseli_agenda_day(date) to authenticated;
