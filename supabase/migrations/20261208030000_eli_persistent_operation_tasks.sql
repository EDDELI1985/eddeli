create table private.eli_operation_task (
 owner_id uuid not null references auth.users(id) on delete cascade,
 id uuid not null,
 objective text not null check(length(objective) between 4 and 700),
 plan text[] not null check(cardinality(plan) between 1 and 6),
 evidence jsonb not null default '[]'::jsonb,
 step integer not null default 1,
 attempts integer not null default 0,
 state text not null default 'pending' check(state in ('pending','retry','approval','complete','failed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(owner_id,id)
);
create table private.eli_operation_receipt (
 owner_id uuid not null,
 task_id uuid not null,
 request_id uuid not null,
 primary key(owner_id,task_id,request_id),
 foreign key(owner_id,task_id) references private.eli_operation_task(owner_id,id) on delete cascade
);
alter table private.eli_operation_task enable row level security;
alter table private.eli_operation_receipt enable row level security;
revoke all on private.eli_operation_task,private.eli_operation_receipt from public,anon,authenticated,service_role;

create function public.eli_operation_task(p_action text,p_task uuid,p_request uuid default null,p_objective text default null,p_plan text[] default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 owner_access boolean:=coalesce(private.eli_control_is_owner(),false);
 representative_access boolean:=coalesce(private.whatseli_can_manage_agenda(),false)
   and exists(select 1 from private.whatseli_agenda_checkin_config where user_id=actor);
 permitted text[];
 job private.eli_operation_task;
 stage text;
 result jsonb;
 event jsonb;
 next_state text;
 succeeded boolean:=false;
 next_step integer;
 error_code text;
 day date:=(now() at time zone 'America/Havana')::date;
begin
 if actor is null or not (owner_access or representative_access) then raise insufficient_privilege; end if;
 if p_task is null then raise invalid_parameter_value; end if;
 permitted:=case when owner_access then array['agenda','elianne','monitor','incidents','access','academy','delivery','resources','repair_monitor']
 else array['agenda','elianne'] end;
 if p_action='start' then
  if p_plan is null or cardinality(p_plan) not between 1 and 6
   or exists(select 1 from unnest(p_plan) item where item is null or not item=any(permitted))
   or cardinality(p_plan)<>(select count(distinct item) from unnest(p_plan) item) then raise invalid_parameter_value; end if;
  if 'repair_monitor'=any(p_plan) and
    (p_plan[cardinality(p_plan)]<>'repair_monitor' or not 'monitor'=any(p_plan)) then raise invalid_parameter_value; end if;
  insert into private.eli_operation_task(owner_id,id,objective,plan)
   values(actor,p_task,btrim(p_objective),p_plan) on conflict do nothing;
 end if;

 select * into job from private.eli_operation_task where owner_id=actor and id=p_task for update;
 if not found then return null; end if;
 if p_action='start' and (job.objective,job.plan) is distinct from (btrim(p_objective),p_plan) then
  raise exception 'La referencia corresponde a otro plan';
 end if;
 if p_action in ('start','status') or job.state in ('complete','failed') then return to_jsonb(job)-'owner_id'; end if;
 if p_request is null or p_action not in ('advance','confirm_monitor') then raise invalid_parameter_value; end if;

 stage:=job.plan[job.step];
 if not stage=any(permitted) then raise insufficient_privilege; end if;
 if p_action='confirm_monitor' and (stage<>'repair_monitor' or job.state<>'approval' or not owner_access) then
  raise insufficient_privilege;
 end if;
 if stage='repair_monitor' and p_action<>'confirm_monitor' then
  update private.eli_operation_task set state='approval',updated_at=now() where owner_id=actor and id=p_task returning * into job;
  return to_jsonb(job)-'owner_id';
 end if;

 insert into private.eli_operation_receipt values(actor,p_task,p_request) on conflict do nothing;
 if not found then return to_jsonb(job)-'owner_id'; end if;

 next_step:=job.step;
 begin
  case stage
   when 'agenda' then
    if owner_access then
     result:=public.eli_agenda_work(day,null);
     result:=jsonb_build_object('fecha',result->'fecha','reservas',result->'reservas','solicitudes_devuelta',jsonb_array_length(result->'pendientes'));
    else
     select jsonb_build_object('fecha',day,'reservas',count(*),'realizadas',count(*) filter(where realizada)) into result
     from public.whatseli_agenda_day(day);
    end if;
   when 'elianne' then
    if owner_access then
     result:=public.whatseli_admin_agenda_checkin();
    else
     result:=public.whatseli_representative_status()-'push_devices';
    end if;
   when 'monitor' then
    result:=public.eli_control_read();
    result:=jsonb_build_object('medido',result->'measured_at','servicios',result->'services','automatizaciones',result->'jobs');
   when 'incidents' then
    result:=public.eli_incident_report();
    result:=jsonb_build_object('eventos_registrados',jsonb_array_length(result->'events'),'fallos_cron_registrados',jsonb_array_length(result->'cron_failures'));
   when 'repair_monitor' then
    result:=jsonb_build_object('cambio_aplicado',public.eli_control_restore_monitor());
    if not exists(select 1 from cron.job where jobname='eli-control-monitor' and username=current_user and active
      and schedule='*/15 * * * *' and command='select private.eli_control_collect()') then
     raise exception 'Verificación posterior fallida';
    end if;
    insert into private.eli_control_audit(actor,request_id,action) values(actor,p_request,'V25: configuración del monitor verificada tras autorización explícita');
    result:=result||jsonb_build_object('configuracion_verificada',true,'ejecucion_posterior','pendiente de observar');
   else result:=public.eli_internal_diagnostics(stage);
  end case;
  if result is null or jsonb_typeof(result) is distinct from 'object' then raise exception 'Herramienta sin evidencia válida'; end if;
  succeeded:=true;
 exception when others then
  get stacked diagnostics error_code=returned_sqlstate;
 end;

 if succeeded then
  next_step:=job.step+1;
  next_state:=case when next_step>cardinality(job.plan) then 'complete' when job.plan[next_step]='repair_monitor' then 'approval' else 'pending' end;
  event:=jsonb_build_object('herramienta',stage,'estado','verificada','fecha',now(),'resultado',result);
 else
  next_state:=case when stage<>'repair_monitor' and error_code in ('40001','40P01','55P03') and job.attempts=0 then 'retry' else 'failed' end;
  event:=jsonb_build_object('herramienta',stage,'estado',next_state,'fecha',now(),'codigo',error_code);
 end if;
 update private.eli_operation_task set evidence=evidence||jsonb_build_array(event),step=next_step,
   attempts=case when succeeded then 0 else attempts+1 end,state=next_state,updated_at=now()
 where owner_id=actor and id=p_task returning * into job;
 return to_jsonb(job)-'owner_id';
end $$;
revoke all on function public.eli_operation_task(text,uuid,uuid,text,text[]) from public,anon,authenticated,service_role;
grant execute on function public.eli_operation_task(text,uuid,uuid,text,text[]) to authenticated;
