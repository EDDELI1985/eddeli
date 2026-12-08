\set ON_ERROR_STOP on
begin;
-- Supabase local desechable. El monitor de producción queda fuera de esta prueba.
insert into auth.users(id,raw_app_meta_data) values
 ('00000000-0000-4000-8000-000000000001','{"v25_fixture_role":"owner"}'),
 ('00000000-0000-4000-8000-000000000002','{"v25_fixture_role":"representative"}'),
 ('00000000-0000-4000-8000-000000000003','{"v25_fixture_role":"client"}');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","app_metadata":{"v25_fixture_role":"owner"}}',true);
alter table private.eli_control_audit add column id bigint generated always as identity;
create table public.whatseli_contacts(user_id uuid primary key references auth.users);
insert into public.whatseli_contacts select id from auth.users;
create table public.whatseli_messages(
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users,
 request_id uuid not null,
 sender text not null,
 body text not null,
 unique(user_id,request_id,sender)
);
create function private.eli_owner_id() returns uuid language sql stable as $$
 select id from auth.users where raw_app_meta_data->>'v25_fixture_role'='owner'
$$;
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
$function$
;
CREATE OR REPLACE FUNCTION private.eli_notice_operation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$
;
create trigger qa_repair_notice after insert on private.eli_control_audit
for each row execute function private.eli_notice_operation();
create trigger qa_operation_notice after update on private.eli_operation_task
for each row execute function private.eli_notice_operation();
create table private.qa_monitor_runs(observed_at timestamptz not null default clock_timestamp());
create or replace function private.eli_control_collect() returns void language sql as $$
 insert into private.qa_monitor_runs default values
$$;
create function private.qa_reject_verification() returns trigger language plpgsql as $$
begin
 if new.action like 'V25: configuración del monitor verificada%'
    and current_setting('eli.qa_reject_verification',true)='on' then
   raise check_violation using message='Fallo controlado durante la verificación posterior';
 end if;
 return new;
end $$;
create trigger qa_reject_verification before insert on private.eli_control_audit
for each row execute function private.qa_reject_verification();
do $$
declare
 owner_id constant uuid := '00000000-0000-4000-8000-000000000001';
 replay_id constant uuid := '00000000-0000-4000-8000-000000000009';
 failure_id constant uuid := '00000000-0000-4000-8000-000000000010';
 recovery_id constant uuid := '00000000-0000-4000-8000-000000000011';
 task jsonb;
 tested_command text;
begin
 -- Baseline de la solución ya probada en el flujo de publicación de V25.
 insert into private.eli_control_audit(actor, action)
 values(owner_id,'Histórico verificado: restablecer configuración del monitor (flujo V25 48099425196)');
 if not private.eli_control_is_owner() or not exists(
   select from private.eli_control_audit
   where actor=owner_id and action='Histórico verificado: restablecer configuración del monitor (flujo V25 48099425196)'
 ) then raise exception 'No se recuperó la solución anterior'; end if;

 perform public.eli_operation_task('start',failure_id,null,'Prueba aislada de fallo posterior',array['monitor','repair_monitor']);
 task:=public.eli_operation_task('advance',failure_id,gen_random_uuid());
 if task->>'state' is distinct from 'approval'
    or task#>>'{evidence,0,resultado,automatizaciones,0,active}' is distinct from 'false' then
  raise exception 'Falta diagnóstico verificable antes de reparar';
 end if;
 task:=public.eli_operation_task('advance',failure_id,gen_random_uuid());
 if task->>'state' is distinct from 'approval' or exists(select from public.whatseli_messages) then
  raise exception 'Se ejecutó una operación sin aprobación';
 end if;
 perform set_config('eli.qa_reject_verification','on',true);
 task:=public.eli_operation_task('confirm_monitor',failure_id,replay_id);
 if task->>'state' is distinct from 'failed' or task#>>'{evidence,1,codigo}' is distinct from '23514'
    or task#>>'{evidence,0,estado}' is distinct from 'verificada'
    or task is distinct from public.eli_operation_task('confirm_monitor',failure_id,gen_random_uuid())
    or not exists(select from cron.job where jobname='eli-control-monitor' and not active and schedule='0 0 1 1 *')
    or exists(select from public.whatseli_messages where body like 'Reparación realizada.%') then
  raise exception 'Falló la reversión o la detención tras error';
 end if;
 raise notice 'PASS fallo posterior 23514, evidencia conservada, reparación revertida y sin reintentos';
 perform set_config('eli.qa_reject_verification','off',true);

 perform public.eli_operation_task('start',recovery_id,null,'Prueba aislada de recuperación del monitor',array['monitor','repair_monitor']);
 task:=public.eli_operation_task('advance',recovery_id,gen_random_uuid());
 if task->>'state' is distinct from 'approval' then raise exception 'Falta autorización específica'; end if;
 task:=public.eli_operation_task('confirm_monitor',recovery_id,gen_random_uuid());
 if task->>'state' is distinct from 'complete'
    or task#>>'{evidence,1,resultado,cambio_aplicado}' is distinct from 'true'
    or task#>>'{evidence,1,resultado,configuracion_verificada}' is distinct from 'true'
    or task is distinct from public.eli_operation_task('confirm_monitor',recovery_id,gen_random_uuid())
    or public.eli_control_restore_monitor() then
  raise exception 'No se verificó la configuración o se duplicó la reparación';
 end if;
 select command into strict tested_command from cron.job
 where jobname='eli-control-monitor' and active and schedule='*/15 * * * *';
 if tested_command <> 'select private.eli_control_collect()' then raise exception 'Comando inesperado'; end if;
 execute tested_command;
 if (select count(*) from private.qa_monitor_runs)<>1
    or (select count(*) from private.eli_control_audit where action like 'V25: configuración del monitor verificada%')<>1
    or (select count(*) from public.whatseli_messages where sender='eli' and body like 'Reparación realizada.%')<>1
    or exists(select from public.whatseli_messages where user_id<>owner_id) then
  raise exception 'La ejecución posterior, la auditoría o el aviso privado no coinciden';
 end if;
 raise notice 'PASS reparación autorizada, configuración y ejecución posterior, auditoría única y un aviso de reparación exclusivo de la administradora';
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","app_metadata":{"v25_fixture_role":"representative"}}',true);
do $$
begin
 if public.eli_operation_task('status','00000000-0000-4000-8000-000000000011') is not null then
  raise exception 'Se filtró la tarea privada a la representante';
 end if;
 begin
  perform public.eli_control_restore_monitor();
  raise exception 'La representante pudo reparar';
 exception when insufficient_privilege then
  raise notice 'PASS representante sin acceso a tarea privada y sin permiso de reparación';
 end;
end $$;
rollback;
