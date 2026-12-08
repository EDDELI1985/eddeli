-- Solo se carga en Supabase desechable de GitHub Actions.
alter table private.eli_control_audit add column id bigint generated always as identity;
alter table private.eli_control_audit add column happened_at timestamptz not null default now();
alter table private.eli_admin_memory add column if not exists diagnostic_plan text;
alter table private.eli_admin_memory add column if not exists created_at timestamptz not null default now();
insert into auth.users(id,raw_app_meta_data) values ('00000000-0000-4000-8000-000000000001','{"v25_fixture_role":"owner"}');
create table public.whatseli_contacts(user_id uuid primary key references auth.users);
insert into public.whatseli_contacts values ('00000000-0000-4000-8000-000000000001');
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
create table private.eli_qa_diagnostic_probe (ready boolean not null);
insert into private.eli_qa_diagnostic_probe values(true);
create or replace function private.eli_diagnostic_snapshot() returns jsonb language sql as $$
 select jsonb_build_object('probe_verified',ready,'measurement','database_read')
 from private.eli_qa_diagnostic_probe where ready
$$;
create or replace function private.eli_investigate_plan(p_plan text) returns jsonb language plpgsql as $$
declare tries integer;
begin
 select diagnostic_retries into strict tries from private.eli_admin_memory
 where request_id=substring(p_plan from 4)::uuid and owner_id=private.eli_owner_id();
 if tries=0 then raise serialization_failure using message='Incidencia reversible del diagnóstico local'; end if;
 return private.eli_diagnostic_snapshot();
end $$;
create or replace function private.eli_dispatch_daily_report() returns void language sql as 'select pg_sleep(0)';
insert into private.eli_admin_memory(owner_id,request_id,note,incident_service,diagnostic_state,diagnostic_evidence,completed_at) values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000031','Se verificó que repetir una lectura de diagnóstico tras un conflicto de serialización recuperó el resultado.',
  'Consulta de diagnóstico aislada','verified','{"recovery":{"action":"retry_diagnostic","code":"40001"}}',clock_timestamp()-interval '2 days'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000032','Se verificó que reintentar un diagnóstico liberó un bloqueo temporal del recurso de lectura.',
  'Consulta de diagnóstico aislada','verified','{"recovery":{"action":"retry_diagnostic","code":"55P03"}}',clock_timestamp()-interval '1 day');
insert into private.eli_admin_memory(owner_id,request_id,note,incident_service,diagnostic_state,diagnostic_evidence,diagnostic_checked_at)
select '00000000-0000-4000-8000-000000000001',id,'Diagnóstico controlado',service,'blocked',jsonb_build_object('sqlstate',code),clock_timestamp()-age
from (values
 ('00000000-0000-4000-8000-000000000011'::uuid,'Consulta de diagnóstico aislada','40001',interval '5 minutes'),
 ('00000000-0000-4000-8000-000000000012'::uuid,'Consulta de diagnóstico aislada','40001',interval '4 minutes'),
 ('00000000-0000-4000-8000-000000000013'::uuid,'Consulta de diagnóstico aislada','40001',interval '3 minutes'),
 ('00000000-0000-4000-8000-000000000014'::uuid,'Consulta de diagnóstico aislada','55P03',interval '2 minutes'),
 ('00000000-0000-4000-8000-000000000015'::uuid,'Consulta de diagnóstico aislada','40001',interval '1 minute')
) fixture(id,service,code,age);
insert into private.eli_control_audit(actor,request_id,action,happened_at)
select '00000000-0000-4000-8000-000000000001',id,'ELI37 autorización retry_diagnostic:00000000-0000-4000-8000-000000000031',clock_timestamp()-age
from (values ('00000000-0000-4000-8000-000000000011'::uuid,interval '1 minute'),('00000000-0000-4000-8000-000000000013'::uuid,interval '31 minutes'),
 ('00000000-0000-4000-8000-000000000014'::uuid,interval '1 minute'),('00000000-0000-4000-8000-000000000015'::uuid,interval '2 minutes')) permit(id,age);
insert into private.eli_control_audit(actor,request_id,action)
values ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000015','ELI37 revocación retry_diagnostic:00000000-0000-4000-8000-000000000031');

create or replace function private.eli_control_is_owner() returns boolean language sql stable set search_path='' as $$
 select auth.uid()=private.eli_owner_id()
$$;
create function private.eli_send_private_notice(event_key text,message_body text)
returns boolean language sql set search_path='' as $$
 with sent as (
  insert into public.whatseli_messages(user_id,request_id,sender,body)
  select user_id,md5('eli-private-notice:'||user_id||':'||event_key)::uuid,'eli',message_body
  from public.whatseli_contacts where user_id=private.eli_owner_id()
  on conflict(user_id,request_id,sender) do nothing returning id
 ) select exists(select from sent)
$$;
update private.eli_admin_memory
 set diagnostic_state='queued',diagnostic_evidence=null,diagnostic_plan='qa-'||request_id
 where owner_id=private.eli_owner_id() and request_id between
 '00000000-0000-4000-8000-000000000011'::uuid and '00000000-0000-4000-8000-000000000015'::uuid;
update private.eli_control_audit
 set action='ELI37 autorización retry_diagnostic:00000000-0000-4000-8000-000000000032'
 where request_id='00000000-0000-4000-8000-000000000014';
create extension if not exists pg_net;
