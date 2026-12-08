create function private.eli_adapt_operation_plan() returns trigger
language plpgsql set search_path='' as $$
declare last_event jsonb; extra text;
begin
 if new.step<=old.step or cardinality(new.plan)>=6 then return new; end if;
 last_event:=new.evidence->-1;
 if last_event->>'estado' is distinct from 'verificada' then return new; end if;
 if last_event->>'herramienta'='monitor' and exists(
   select 1 from jsonb_array_elements(coalesce(nullif(last_event->'resultado'->'automatizaciones','null'::jsonb),'[]')) item
   where item->>'last_status'='failed' or item->>'active'='false'
 ) then extra:='incidents';
 end if;
 if extra is null or extra=any(new.plan) then return new; end if;
 new.plan:=new.plan[1:new.step-1]||array[extra]||coalesce(new.plan[new.step:cardinality(new.plan)],array[]::text[]);
 new.state:='pending';
 new.evidence:=jsonb_set(new.evidence,array[(jsonb_array_length(new.evidence)-1)::text,'adaptacion'],
   jsonb_build_object('etapa',extra,'motivo','El monitor registró una automatización desactivada o fallida'));
 return new;
end $$;
create trigger eli_adapt_operation_plan before update of evidence on private.eli_operation_task
for each row execute function private.eli_adapt_operation_plan();
