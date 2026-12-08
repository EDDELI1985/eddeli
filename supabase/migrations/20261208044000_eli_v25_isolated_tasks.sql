create table eli_v25_test.tasks (
 actor uuid not null, id uuid primary key default gen_random_uuid(), objective text not null,
 plan text[] not null, evidence jsonb not null default '[]', step integer not null default 1,
 revised boolean not null default false, created_at timestamptz not null default now()
);
alter table eli_v25_test.tasks enable row level security;
create index on eli_v25_test.tasks(actor,created_at desc);
create function public.eli_v25_test_task(p_action text,p_objective text default null,p_plan text[] default null,p_id uuid default null,p_step integer default null,p_extra text default null,p_hypothesis text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); owner_access boolean; allowed text[]; task eli_v25_test.tasks; tool text; result jsonb;
begin
 owner_access:=uid='055483e6-7fe5-4353-b564-581fc0522a50' and private.eli_control_is_owner();
 if not coalesce(owner_access,false) and not coalesce(uid='3dd8921c-e688-4def-bfba-c2969f0fd1b7' and private.whatseli_can_manage_agenda(),false) then raise insufficient_privilege; end if;
 allowed:=case when owner_access then array['agenda','elianne','incidents','academy','delivery','resources','access'] else array['agenda','elianne'] end;
 if p_action='start' then
  if coalesce(length(btrim(p_objective)),0) not between 4 and 700 or coalesce(cardinality(p_plan),0) not between 1 and 4
   or exists(select 1 from unnest(p_plan) t where t is null or not t=any(allowed))
   or cardinality(p_plan)<>(select count(distinct t) from unnest(p_plan) t) then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended('v25-test:'||uid::text,0));
  if (select count(*) from eli_v25_test.tasks where actor=uid and created_at>=date_trunc('day',now(),'UTC'))>=5 then raise exception 'Límite diario de planes'; end if;
  insert into eli_v25_test.tasks(actor,objective,plan) values(uid,btrim(p_objective),p_plan) returning * into task;
  return to_jsonb(task)-'actor';
 end if;
 select * into task from eli_v25_test.tasks where actor=uid and (p_id is null or id=p_id)
 order by created_at desc,id limit 1 for update;
 if not found then return null; end if;
 if p_action='status' then return to_jsonb(task)-'actor'; end if;
 if p_id is null or p_step is distinct from task.step then return to_jsonb(task)-'actor'; end if;
 if p_action='adapt' then
  if task.revised or task.step<2 or cardinality(task.plan)>=5 or p_extra is null or not p_extra=any(allowed) or p_extra=any(task.plan)
   or coalesce(length(btrim(p_hypothesis)),0) not between 4 and 260 then raise invalid_parameter_value; end if;
  update eli_v25_test.tasks set plan=plan[1:step-1]||array[p_extra]||coalesce(plan[step:cardinality(plan)],array[]::text[]),
   revised=true,evidence=evidence||jsonb_build_array(jsonb_build_object('hipotesis',p_hypothesis,'siguiente',p_extra))
  where id=task.id returning * into task;
 elsif p_action='advance' then
  tool:=task.plan[task.step];
  if tool is null then return to_jsonb(task)-'actor'; end if;
  if not tool=any(allowed) then raise insufficient_privilege; end if;
  case tool
   when 'agenda' then select jsonb_build_object('reservas',count(*),'realizadas',count(*) filter(where realizada)) into result from public.whatseli_agenda_day((now() at time zone 'America/Havana')::date);
   when 'elianne' then
    result:=case when owner_access then public.whatseli_admin_agenda_checkin() else public.whatseli_representative_status()-'push_devices' end;
   when 'incidents' then
    result:=public.eli_incident_report();
    result:=jsonb_build_object('eventos',jsonb_array_length(result->'events'),'fallos_cron',jsonb_array_length(result->'cron_failures'));
   else result:=public.eli_internal_diagnostics(tool);
  end case;
  if jsonb_typeof(result) is distinct from 'object' then raise exception 'Resultado sin evidencia'; end if;
  update eli_v25_test.tasks set step=step+1,evidence=evidence||jsonb_build_array(jsonb_build_object('herramienta',tool,'resultado',result,'fecha',now()))
  where id=task.id returning * into task;
 else raise invalid_parameter_value; end if;
 return to_jsonb(task)-'actor';
end $$;
revoke all on function public.eli_v25_test_task(text,text,text[],uuid,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function public.eli_v25_test_task(text,text,text[],uuid,integer,text,text) to authenticated;
