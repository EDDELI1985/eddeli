create function public.eli_v25_adapt_operation_task(
 p_task uuid, p_step integer, p_tool text, p_hypothesis text
) returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare
 actor uuid := auth.uid();
 owner_access boolean := coalesce(private.eli_control_is_owner(),false);
 representative_access boolean := coalesce(private.whatseli_can_manage_agenda(),false)
   and exists(select 1 from private.whatseli_agenda_checkin_config where user_id=actor);
 permitted text[];
 job private.eli_operation_task;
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

 select * into job from private.eli_operation_task
 where owner_id=actor and id=p_task for update;
 if not found then return null; end if;
 if job.step is distinct from p_step or job.step<2 or job.state not in ('pending','complete')
   or cardinality(job.plan)>=6 or p_tool=any(job.plan) or 'repair_monitor'=any(job.plan)
   or (job.evidence->-1->>'estado') is distinct from 'verificada'
   or exists(select 1 from jsonb_array_elements(job.evidence) entry where entry ? 'adaptacion') then
  return to_jsonb(job)-'owner_id';
 end if;

 update private.eli_operation_task
 set plan=coalesce(job.plan[1:job.step-1],array[]::text[]) || array[p_tool]
   || coalesce(job.plan[job.step:cardinality(job.plan)],array[]::text[]),
   evidence=job.evidence || jsonb_build_array(jsonb_build_object(
     'fecha',now(),'adaptacion',jsonb_build_object('etapa',p_tool,'motivo',btrim(p_hypothesis)))),
   state='pending',updated_at=now()
 where owner_id=actor and id=p_task returning * into job;
 return to_jsonb(job)-'owner_id';
end
$function$;

revoke all on function public.eli_v25_adapt_operation_task(uuid,integer,text,text) from public, anon;
grant execute on function public.eli_v25_adapt_operation_task(uuid,integer,text,text) to authenticated;
