create table eli_v25_test.normal_tasks (like private.eli_operation_task including defaults including constraints including indexes);
create table eli_v25_test.normal_receipts (like private.eli_operation_receipt including defaults including constraints including indexes);
create table eli_v25_test.normal_read_fixtures(tool text primary key,result jsonb not null);
insert into eli_v25_test.normal_read_fixtures values
 ('agenda','{"reservas":4,"realizadas":2,"solicitudes_devuelta":2}'),
 ('incidents','{"eventos_registrados":2,"fallos_cron_registrados":1}'),
 ('monitor','{"servicios_operativos":3,"automatizaciones_con_error":1}'),
 ('delivery','{"retrasadas":2}'),('access','{"fallos":0}'),('academy','{"incidencias":0}'),
 ('elianne','{"pendientes":2}'),('resources','{"disponible":true}');
CREATE OR REPLACE FUNCTION public.eli_v25_iso_operation_task(p_action text, p_task uuid, p_request uuid DEFAULT NULL::uuid, p_objective text DEFAULT NULL::text, p_plan text[] DEFAULT NULL::text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 actor uuid:=auth.uid();
 owner_access boolean:=coalesce(private.eli_control_is_owner(),false);
 representative_access boolean := false;
 permitted text[];
 job eli_v25_test.normal_tasks;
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
 if p_action='confirm_monitor' or 'repair_monitor'=any(coalesce(p_plan,array[]::text[])) then raise insufficient_privilege; end if;
 if p_task is null then raise invalid_parameter_value; end if;
 permitted:=case when owner_access then array['agenda','elianne','monitor','incidents','access','academy','delivery','resources','repair_monitor']
 else array['agenda','elianne'] end;
 if p_action='start' then
  if p_plan is null or cardinality(p_plan) not between 1 and 6
   or exists(select 1 from unnest(p_plan) item where item is null or not item=any(permitted))
   or cardinality(p_plan)<>(select count(distinct item) from unnest(p_plan) item) then raise invalid_parameter_value; end if;
  if 'repair_monitor'=any(p_plan) and
    (p_plan[cardinality(p_plan)]<>'repair_monitor' or not 'monitor'=any(p_plan)) then raise invalid_parameter_value; end if;
  insert into eli_v25_test.normal_tasks(owner_id,id,objective,plan)
   values(actor,p_task,btrim(p_objective),p_plan) on conflict do nothing;
 end if;

 select * into job from eli_v25_test.normal_tasks where owner_id=actor and id=p_task for update;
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
  update eli_v25_test.normal_tasks set state='approval',updated_at=now() where owner_id=actor and id=p_task returning * into job;
  return to_jsonb(job)-'owner_id';
 end if;

 insert into eli_v25_test.normal_receipts values(actor,p_task,p_request) on conflict do nothing;
 if not found then return to_jsonb(job)-'owner_id'; end if;

 next_step:=job.step;
 begin
  select fixture.result into result from eli_v25_test.normal_read_fixtures fixture where fixture.tool=stage;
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
 update eli_v25_test.normal_tasks set evidence=evidence||jsonb_build_array(event),step=next_step,
   attempts=case when succeeded then 0 else attempts+1 end,state=next_state,updated_at=now()
 where owner_id=actor and id=p_task returning * into job;
 return to_jsonb(job)-'owner_id';
end $function$

;
create function public.eli_v25_iso_v25_adapt_operation_task(
 p_task uuid, p_step integer, p_tool text, p_hypothesis text
) returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare
 actor uuid := auth.uid();
 owner_access boolean := coalesce(private.eli_control_is_owner(),false);
 representative_access boolean := false;
 permitted text[];
 job eli_v25_test.normal_tasks;
begin
 if actor is null or not (owner_access or representative_access) then
  raise insufficient_privilege;
 end if;
 permitted := case when owner_access then array['agenda','elianne','monitor','incidents','access','academy','delivery','resources']
   else array['agenda','elianne'] end;
 if p_tool is null or not p_tool=any(permitted) then raise insufficient_privilege; end if;
 if p_hypothesis is null or char_length(btrim(p_hypothesis)) not between 4 and 260 then
  raise invalid_parameter_value;
 end if;

 select * into job from eli_v25_test.normal_tasks
 where owner_id=actor and id=p_task for update;
 if not found then return null; end if;
 if job.step is distinct from p_step or job.step<2 or job.state not in ('pending','complete')
   or cardinality(job.plan)>=6 or p_tool=any(job.plan) or 'repair_monitor'=any(job.plan)
   or (job.evidence->-1->>'estado') is distinct from 'verificada'
   or exists(select 1 from jsonb_array_elements(job.evidence) entry where entry ? 'adaptacion') then
  return to_jsonb(job)-'owner_id';
 end if;

 update eli_v25_test.normal_tasks
 set plan=coalesce(job.plan[1:job.step-1],array[]::text[]) || array[p_tool]
   || coalesce(job.plan[job.step:cardinality(job.plan)],array[]::text[]),
   evidence=job.evidence || jsonb_build_array(jsonb_build_object(
     'fecha',now(),'adaptacion',jsonb_build_object('etapa',p_tool,'motivo',btrim(p_hypothesis)))),
   state='pending',updated_at=now()
 where owner_id=actor and id=p_task returning * into job;
 return to_jsonb(job)-'owner_id';
end
$function$;

revoke all on function public.eli_v25_iso_v25_adapt_operation_task(uuid,integer,text,text) from public, anon;
grant execute on function public.eli_v25_iso_v25_adapt_operation_task(uuid,integer,text,text) to authenticated;

CREATE OR REPLACE FUNCTION public.eli_v25_iso_find_operation_tasks(p_query text)
 RETURNS TABLE(id uuid, objective text, state text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select t.id,t.objective,t.state
 from eli_v25_test.normal_tasks t
 where t.owner_id=auth.uid()
 and private.eli_control_is_owner()
 and length(btrim(p_query)) between 3 and 150
 and (position(lower(btrim(p_query)) in lower(t.objective))>0
   or to_tsvector('pg_catalog.spanish',t.objective) @@ plainto_tsquery('pg_catalog.spanish',p_query))
 order by (lower(t.objective)=lower(btrim(p_query))) desc,t.updated_at desc limit 5
$function$

;
revoke all on function public.eli_v25_iso_operation_task(text,uuid,uuid,text,text[]) from public, anon;
grant execute on function public.eli_v25_iso_operation_task(text,uuid,uuid,text,text[]) to authenticated;
revoke all on function public.eli_v25_iso_find_operation_tasks(text) from public, anon;
grant execute on function public.eli_v25_iso_find_operation_tasks(text) to authenticated;
