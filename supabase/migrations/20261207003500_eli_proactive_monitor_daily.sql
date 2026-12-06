alter table private.eli_admin_memory add column incident_service text;
alter table private.eli_admin_memory add column incident_start timestamptz;
create unique index eli_one_investigation_per_incident on private.eli_admin_memory(incident_service,incident_start) where incident_service is not null;

create function private.eli_owner_id() returns uuid language sql stable set search_path='' as $$
 select u.id from auth.users u join public.profiles p on p.id=u.id
 where lower(u.email)='beautyelistudio@gmail.com' and u.email_confirmed_at is not null and p.role='admin' and p.approval_status='approved'
$$;
create function private.eli_investigate_confirmed_incident() returns trigger language plpgsql set search_path='' as $$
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
end $$;
create trigger eli_investigate_confirmed_incident after update of checked_at on private.eli_control_probe
for each row execute function private.eli_investigate_confirmed_incident();

create table private.eli_daily_report_preferences (
 owner_id uuid primary key references auth.users(id),
 enabled boolean not null default false,
 report_hour integer not null default 9 check(report_hour between 0 and 23),
 last_report_day date
);
alter table private.eli_daily_report_preferences enable row level security;
revoke all on private.eli_daily_report_preferences from public,anon,authenticated;

create function public.eli_daily_report_settings(p_enabled boolean default null,p_hour integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 if p_enabled is not null then
  insert into private.eli_daily_report_preferences(owner_id,enabled,report_hour) values(auth.uid(),p_enabled,coalesce(p_hour,9))
  on conflict(owner_id) do update set enabled=excluded.enabled,report_hour=coalesce(p_hour,private.eli_daily_report_preferences.report_hour);
 end if;
 return coalesce((select jsonb_build_object('activo',enabled,'hora',report_hour,'ultimo',last_report_day)
 from private.eli_daily_report_preferences where owner_id=auth.uid()),'{"activo":false,"hora":9}'::jsonb);
end $$;
revoke all on function public.eli_daily_report_settings(boolean,integer) from public,anon,authenticated;
grant execute on function public.eli_daily_report_settings(boolean,integer) to authenticated;

create function private.eli_dispatch_daily_report() returns void language plpgsql set search_path='' as $$
declare owner uuid; pref record; local_now timestamp:=now() at time zone 'America/Havana'; day date:=local_now::date; snapshot jsonb; op jsonb; body text;
begin
 owner:=private.eli_owner_id();
 select * into pref from private.eli_daily_report_preferences where owner_id=owner and enabled for update;
 if not found or pref.last_report_day=day or extract(hour from local_now)<pref.report_hour then return; end if;
 snapshot:=private.eli_diagnostic_snapshot();
 op:=coalesce(snapshot->'operacion','{}');
 body:=format(E'Informe administrativo EDDELI · %s (Cuba)\nMedición operativa: %s\nCitas hoy: %s · Consultas a Elianne en 24 h: %s · Respondidas: %s\nFallos de sonda confirmados: %s · Tareas pendientes: %s · Bloqueadas: %s\nReparaciones registradas en 24 h: %s\nRecursos: consumo y cuota del proveedor sin medición disponible.',
 day,coalesce(snapshot->>'medicion_operacion','sin datos'),coalesce(op->>'cuba_reservations_today','sin datos'),coalesce(op->>'elianne_checkins_24h','sin datos'),coalesce(op->>'elianne_checkins_answered_24h','sin datos'),
 (select count(*) from jsonb_array_elements(coalesce(snapshot->'servicios','[]')) s where s->>'estado'='fallo_de_sonda_confirmado'),
 (select count(*) from private.eli_admin_memory m where m.owner_id=owner and m.kind='task' and m.completed_at is null and m.archived_at is null),
 (select count(*) from private.eli_admin_memory m where m.owner_id=owner and m.diagnostic_state='blocked' and m.archived_at is null),
 (select count(*) from private.eli_control_audit a where a.actor=owner and a.happened_at>=now()-interval '24 hours'));
 insert into public.whatseli_messages(user_id,request_id,sender,body) values(owner,gen_random_uuid(),'eli',body);
 update private.eli_daily_report_preferences set last_report_day=day where owner_id=owner;
end $$;
revoke all on function private.eli_owner_id(),private.eli_investigate_confirmed_incident(),private.eli_dispatch_daily_report() from public,anon,authenticated;

CREATE OR REPLACE FUNCTION private.eli_run_diagnostic_tasks()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare task record; evidence jsonb;
begin
 for task in select owner_id,request_id,diagnostic_plan,incident_service from private.eli_admin_memory
 where diagnostic_state='queued' and archived_at is null and completed_at is null
 order by created_at limit 4 for update skip locked loop
  begin
   if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=task.owner_id and lower(u.email)='beautyelistudio@gmail.com' and u.email_confirmed_at is not null and p.role='admin' and p.approval_status='approved') then
    raise insufficient_privilege;
   end if;
   evidence:=case when task.diagnostic_plan is null then private.eli_diagnostic_snapshot() else private.eli_investigate_plan(task.diagnostic_plan) end;
   update private.eli_admin_memory set diagnostic_state='verified',diagnostic_evidence=evidence,diagnostic_checked_at=now(),completed_at=now()
   where owner_id=task.owner_id and request_id=task.request_id;
  exception when others then
   update private.eli_admin_memory set diagnostic_state='blocked',diagnostic_evidence=jsonb_build_object('error','No se pudo verificar el diagnóstico','sqlstate',sqlstate),diagnostic_checked_at=now()
   where owner_id=task.owner_id and request_id=task.request_id;
  end;
  if task.diagnostic_plan is not null or task.incident_service is not null then
   begin
    insert into public.whatseli_messages(user_id,request_id,sender,body)
    select owner_id,gen_random_uuid(),'eli','Investigación finalizada ('||diagnostic_state||'). Consulta «Estado de mi auditoría». ID '||request_id
    from private.eli_admin_memory where owner_id=task.owner_id and request_id=task.request_id and diagnostic_state in ('verified','blocked')
    and exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=task.owner_id and lower(u.email)='beautyelistudio@gmail.com' and u.email_confirmed_at is not null and p.role='admin' and p.approval_status='approved');
   exception when others then
    raise warning 'No se pudo registrar el aviso de investigación (SQLSTATE %)',sqlstate;
   end;
  end if;
 end loop;
 begin
  perform private.eli_dispatch_daily_report();
 exception when others then
  raise warning 'No se pudo generar el informe diario (SQLSTATE %)',sqlstate;
 end;
end $function$
;