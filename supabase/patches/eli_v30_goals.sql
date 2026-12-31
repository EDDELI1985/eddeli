-- EDDELI V30 candidate on 60ad1d68. Install as one transaction after approval.
-- One owner, one editable target per indicator and calendar period in Havana.
create table private.eli_v30_goals(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null,
 horizon text not null check(horizon in ('day','week','month')),
 metric text not null check(metric in ('reserved','completed')),
 starts date not null, ends date not null check(ends>=starts),
 target int not null check(target between 1 and 10000),
 state text not null default 'active' check(state in ('active','met','missed','unknown','cancelled')),
 progress jsonb, updated_at timestamptz not null default now(),
 unique(owner_id,horizon,metric,starts)
);
alter table private.eli_v30_goals enable row level security;
revoke all on private.eli_v30_goals from public,anon,authenticated;

-- The existing V29 ledger keeps the last 180 days of plans and decisions.
-- V29 supplies reservation closes. Only record completed counts at that exact cut.
create function private.eli_v30_measure(o uuid,d date,live jsonb)
returns void language plpgsql set search_path='' as $$
declare
 g private.eli_v30_goals%rowtype; actual int; samples int; expected int;
 remaining int; gap int; final boolean; verdict text; info jsonb; until_day date;
begin
 for g in select * from private.eli_v30_goals where owner_id=o and state='active'
   and starts<=d order by ends,id for update
 loop
   final:=g.ends<d or (g.ends=d and live is null);
   until_day:=least(g.ends,case when live is null then d else d-1 end);
   select count(*) into expected from generate_series(0,until_day-g.starts) j
     where extract(isodow from g.starts+j)<>1;
   select count(v),sum(v)::int into samples,actual from (
     select case g.metric when 'reserved' then h.reserved else (c.evidence->>'completed')::int end v
     from private.eli_v29_days h left join private.eli_v29_decisions c
      on c.owner_id=o and c.day=h.day and c.kind='v30:close'
     where h.owner_id=o and h.day between g.starts and until_day and extract(isodow from h.day)<>1
   ) totals;
   if live is not null and d<=g.ends then
     actual:=coalesce(actual,0)+(live->>g.metric)::int;
   end if;
   select count(*) into remaining from generate_series(0,g.ends-until_day-1) i
     where extract(isodow from until_day+1+i)<>1;
   gap:=greatest(g.target-coalesce(actual,0),0);
   verdict:=case when not final then 'active'
      when samples<>expected or expected=0 then 'unknown'
      when gap=0 then 'met' else 'missed' end;
   info:=jsonb_build_object('as_of',d,'observed',actual,'missing',expected-samples,
     'provisional',not final and live is not null,'days_left',remaining,
     'gap',case when expected=samples and actual is not null then gap end,
     'pace',case when remaining>0 and expected=samples and actual is not null then ceil(gap::numeric/remaining) end);
   if g.progress is distinct from info or g.state<>verdict then
     update private.eli_v30_goals set progress=info,state=verdict,updated_at=now() where id=g.id;
   end if;
   if final then
     insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence,result)
       values(o,d,'v30:evaluation:'||g.id,2,jsonb_build_object('target',g.target,'metric',g.metric,'period',g.horizon),
         info||jsonb_build_object('state',verdict)) on conflict do nothing;
   end if;
 end loop;
end $$;
revoke all on function private.eli_v30_measure(uuid,date,jsonb) from public,anon,authenticated;

-- Same one-day snapshot, V29 quality gate and existing delivery channel.
-- No automated calls to a model or worker. One current plan, at most three tasks.
create function private.eli_v30_cycle(snap jsonb,local_now timestamp)
returns void language plpgsql set search_path='' as $$
declare
 o uuid:=private.eli_owner_id(); d date:=local_now::date; t time:=local_now::time;
 a jsonb:=snap->'days'->(d::text); items jsonb:=snap->'appointments';
 candidate jsonb; chosen jsonb; prev jsonb; summary text; slots text;
 busy int; approvals int; unresolved int; prior int; refill int; bad int;
 g record; focus text; need int; wanted text; basis text; digest text;
begin
 if o is null or d is null or extract(isodow from d)=1 or
    not pg_try_advisory_xact_lock(60173830) then return; end if;
 -- Settle overdue goals even when the last cut was missed. No imputed zeros.
 if exists(select from private.eli_v30_goals where owner_id=o and state='active' and ends<d) then
    perform private.eli_v30_measure(o,d-1,null);
 end if;
 if t>=time '20:00' and t<time '21:00' then
    if exists(select from private.eli_v29_days where owner_id=o and day=d and captured=t)
       and snap->'club_verified'='true'::jsonb then
      insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence)
        values(o,d,'v30:close',3,jsonb_build_object('completed',(a->>'completed')::int))
        on conflict do nothing;
      if found then
        perform private.eli_v30_measure(o,d,null);
        -- Record observed outcomes separately from self-reported actions.
        update private.eli_v29_decisions set result=coalesce(result,'{}'::jsonb)||
          jsonb_build_object('reserved',a->'reserved','completed',a->'completed',
            'unconfirmed',a->'to_confirm','at_close',t)
          where owner_id=o and day=d and (kind like 'v30:action:%' or kind='v30:plan');
      end if;
    end if;
    return;
 end if;
 if t<time '09:00' or t>=time '17:00' then return; end if;
 -- Require V29 to have accepted a complete daily review; recheck current coverage.
 if snap->'club_verified' is distinct from 'true'::jsonb
    or a->>'conflicts' is distinct from '0'
    or jsonb_typeof(items) is distinct from 'array'
    or (snap->>'appointment_total')::integer is distinct from jsonb_array_length(items)
    or not exists(select from private.eli_v29_decisions where owner_id=o and day=d and kind='review')
    or (a->>'reserved')::int is distinct from (a->>'confirmed')::int+(a->>'completed')::int
    or (a->>'pending')::int is distinct from (a->>'confirmed')::int+(a->>'to_confirm')::int
    or (a->>'completed') is null or (a->>'to_confirm') is null then
   update private.eli_v29_decisions set result='{"stale":true}' where owner_id=o and day=d
     and kind='v30:plan' and result is null;
   return;
 end if;
 perform private.eli_v30_measure(o,d,a);
 select count(*) filter(where status in ('working','queued')),count(*) filter(where status='approval')
   into busy,approvals from private.eli_v27_tasks where actor=o and status in ('working','queued','approval');
 select count(*) into unresolved from private.eli_admin_memory where owner_id=o and archived_at is null
   and completed_at is null and incident_service like 'V28/%';
 
 select coalesce(max((evidence->>'misses')::int) filter(where kind='slots'),0),
    coalesce(max(jsonb_array_length(evidence->'refs')) filter(where kind='refill'),0)
   into bad,refill from private.eli_v29_decisions where owner_id=o and day=d and kind in ('slots','refill');
 select string_agg(v,', ' order by v) into slots from
    (select distinct v from jsonb_array_elements_text(case when jsonb_typeof(a->'available')='array'
       then a->'available' else '[]'::jsonb end) s(v)
     where v ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and d+v::time>=local_now+interval '60 minutes'
     order by v limit 3) x;
 -- Goals overlap. Do not add a daily gap to a weekly or monthly gap.
 select horizon,metric,target,progress,ends into g from private.eli_v30_goals
   where owner_id=o and state='active' and d between starts and ends
     and ((progress->>'gap')::int>0 or (progress->>'missing')::int>0)
   order by ends, (progress->>'pace')::int desc nulls last,metric,id limit 1;
 if found then
   need:=(g.progress->>'gap')::int; wanted:=g.metric;
   focus:=format('Meta %s de %s · %s de %s observadas. %s',
     case g.horizon when 'day' then 'diaria' when 'week' then 'semanal' else 'mensual' end,
     case wanted when 'reserved' then 'reservas' else 'citas realizadas' end,
     g.progress->>'observed',g.target,
     case when need is null then 'Faltan cierres. Avance parcial.'
       else format('Faltan %s. Ritmo orientativo de %s por día de apertura restante, incluido hoy.',need,g.progress->>'pace') end);
 end if;
 select count(*) into prior from (select id from private.eli_v30_goals where owner_id=o
   and metric=wanted and state='missed' and ends>=d-30 order by ends desc limit 3) h;
 basis:=format('Agenda verificada · %s reservas, %s realizadas y %s solicitudes por confirmar.',
    a->>'reserved',a->>'completed',a->>'to_confirm');
 candidate:='[]';
 if (a->>'to_confirm')::int>0 then
    candidate:=candidate||jsonb_build_object('key','confirm','rank',1,'text',
     format('Revisar %s solicitudes antes de ofrecer otros turnos. Contrastar la agenda del Club.',a->>'to_confirm'));
 end if;
 if approvals+unresolved>0 then
    candidate:=candidate||jsonb_build_object('key','admin','rank',1,'text',
      format('Revisar %s autorizaciones y %s incidencias abiertas en el Centro de Control. Resolver primero los bloqueos.',approvals,unresolved));
 end if;
 if coalesce((a->>'past_pending')::int,0)>0 then
    candidate:=candidate||jsonb_build_object('key','receipts','rank',2,'text',
       format('Contrastar %s citas ya pasadas con los comprobantes antes del cierre. No dar por hecho que se realizaron.',a->>'past_pending'));
 end if;
 if focus is not null and need is null then
    candidate:=candidate||jsonb_build_object('key','coverage','rank',2,'text',
      'Revisar los días sin cierre verificado antes de valorar el cumplimiento de la meta.');
 elsif need>0 and wanted='completed' and (a->>'remaining')::int>0 then
    candidate:=candidate||jsonb_build_object('key','prepare','rank',2,'text',
      format('Preparar materiales para las %s citas restantes. Verificar los comprobantes al terminar.',a->>'remaining'));
 end if;
 if need>0 and (bad>=3 or prior>0) and refill>0 then
    candidate:=candidate||jsonb_build_object('key','loyalty','rank',2,'text',
      format('Hay %s posibles retoques. Revisar las referencias privadas de V29 y comprobar la agenda futura antes de decidir un seguimiento.',refill));
 elsif need>0 and slots is not null and bad<3 then
    candidate:=candidate||jsonb_build_object('key','offer','rank',2,'text',
      format('Borrador comercial · «Hoy tenemos disponibilidad a las %s. Consulta tu servicio por WhatsApp Business». Revalidar los turnos antes de publicar.',slots));
 elsif need>0 and (slots is null or bad>=3) then
    candidate:=candidate||jsonb_build_object('key','capacity','rank',3,'text',
      case when bad>=3 then 'Tres sugerencias anteriores quedaron sin ocupación. Comparar franjas y preparar una oferta diferente para el próximo día de apertura.'
       else 'Sin disponibilidad verificada con una hora de margen. Revisar la capacidad del próximo día de apertura antes de promocionar.' end);
 end if;
 if busy>0 then
    candidate:=candidate||jsonb_build_object('key','queue','rank',3,'text',
       format('Esperar los %s trabajos en curso antes de solicitar otra lectura.',busy));
 end if;
 select coalesce(jsonb_agg(x order by pos),'[]'::jsonb),string_agg(
    case x->>'rank' when '1' then 'Urgente' when '2' then 'Importante' else 'Secundaria' end||' · '||(x->>'text'),E'\n' order by pos)
   into chosen,summary from (
     select x,pos from jsonb_array_elements(candidate) with ordinality z(x,pos)
     where not exists(select from private.eli_v29_decisions h where h.owner_id=o and h.day=d
       and h.kind='v30:action:'||(x->>'key'))
     order by pos limit case when busy>=3 then 2 else 3 end
   ) ranked;
 select evidence into prev from private.eli_v29_decisions where owner_id=o and day=d and kind='v30:plan';
 if prev is null and summary is null and focus is null then return; end if;
 candidate:=jsonb_build_object('goal',focus,'basis',basis,'tasks',chosen,'busy',busy,
   'recent_misses',prior,'slot_misses',bad,'time',to_char(t,'HH24:MI'));
 if (prev-'time') is not distinct from (candidate-'time') then
   update private.eli_v29_decisions set result=null where owner_id=o and day=d and kind='v30:plan' and result is not null;
   return;
 end if;
 insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence)
   values(o,d,'v30:plan',coalesce((chosen->0->>'rank')::int,3),candidate)
   on conflict(owner_id,day,kind) do update set evidence=excluded.evidence,priority=excluded.priority,result=null;
 insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence)
   values(o,d,'v30:version:'||to_char(t,'HH24MI'),3,candidate) on conflict do nothing;
 if summary is not null and not exists(select from private.eli_v29_decisions where owner_id=o and day=d and kind='v30:sent') then
   digest:=concat_ws(E'\n','ELI V30 · Plan privado de '||to_char(d,'DD/MM')||' · '||to_char(t,'HH24:MI')||' Cuba',basis,focus,
     'Propuestas para tu revisión',summary,'El plan actualizado está en el Centro de Control.');
   if private.eli_send_private_notice('v30:plan:'||d,digest) then
     insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence)
       values(o,d,'v30:sent',3,jsonb_build_object('at',t)) on conflict do nothing;
   end if;
 end if;
end $$;
revoke all on function private.eli_v30_cycle(jsonb,timestamp) from public,anon,authenticated;

-- Owner interface. No free-form objectives, recipients, SQL or synthetic dates.
create function public.eli_v30_board(p_action text default 'read', p_args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 o uuid:=auth.uid(); local_now timestamp:=now() at time zone 'America/Havana'; d date:=local_now::date;
 h text:=p_args->>'horizon'; m text:=p_args->>'metric'; n int; lo date; hi date;
 gid uuid; k text:=p_args->>'key'; item jsonb; board jsonb; prior_target int; job jsonb;
 tid uuid:=md5('eli-v30-report:'||o||':'||d)::uuid; event jsonb;
begin
 if o is null or o is distinct from private.eli_owner_id() or private.eli_control_is_owner() is not true then
    raise insufficient_privilege using message='Solo la propietaria'; end if;
 if p_action is null or p_action not in ('read','set','cancel','done','skip','report') or
   jsonb_typeof(p_args) is distinct from 'object' then raise invalid_parameter_value; end if;
 if p_action<>'read' then
   if p_args->>'day' is distinct from d::text then raise exception 'Actualiza el día de Cuba'; end if;
   perform pg_advisory_xact_lock(60173830);
 end if;
 if p_action='set' then
   if h is null or h not in ('day','week','month') or m is null or m not in ('reserved','completed')
      or coalesce(p_args->>'target','') !~ '^[1-9][0-9]{0,4}$' then raise invalid_parameter_value; end if;
   n:=(p_args->>'target')::int;
   lo:=date_trunc(h,local_now)::date;
   hi:=case h when 'day' then lo when 'week' then lo+6 else (lo+interval '1 month')::date-1 end;
   if n>10000 or (h='day' and extract(isodow from d)=1) or
     (hi=d and exists(select from private.eli_v29_days where owner_id=o and day=d)) then
      raise exception 'Meta fuera de plazo o rango'; end if;
   select target into prior_target from private.eli_v30_goals
      where owner_id=o and horizon=h and metric=m and starts=lo and state='active';
   if prior_target is distinct from n then
     insert into private.eli_v30_goals(owner_id,horizon,metric,starts,ends,target)
       values(o,h,m,lo,hi,n) on conflict(owner_id,horizon,metric,starts)
       do update set target=excluded.target,state='active',progress=null,updated_at=now()
       where private.eli_v30_goals.state in ('active','cancelled') returning id into gid;
     if gid is null then raise exception 'Periodo cerrado'; end if;
     event:=jsonb_build_object('goal',gid,'action','set','from',prior_target,'target',n,'metric',m,'horizon',h);
   end if;
 elsif p_action='cancel' then
   update private.eli_v30_goals set state='cancelled',updated_at=now()
     where owner_id=o and id=(p_args->>'id')::uuid and state='active' and ends>=d
     returning id,target into gid,prior_target;
   if not found then raise exception 'Meta no disponible'; end if;
   event:=jsonb_build_object('goal',gid,'action','cancel','target',prior_target);
 elsif p_action in ('done','skip') then
   select x into item from private.eli_v29_decisions z cross join lateral jsonb_array_elements(z.evidence->'tasks') x
     where z.owner_id=o and z.day=d and z.kind='v30:plan' and z.result is null and x->>'key'=k
       and local_now::time<time '17:00' and exists(select from private.eli_control_state cs where singleton
         and cs.measured_at>=now()-interval '35 minutes' and cs.metrics->>'agenda_day'=d::text and cs.metrics->>'agenda_verified'='true')
       and z.evidence->>'time'=p_args->>'version';
   if not found then raise exception 'Plan modificado o no disponible'; end if;
   insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence,result)
     values(o,d,'v30:action:'||k,(item->>'rank')::int,item,jsonb_build_object('owner_decision',p_action,'at',now()))
     on conflict do nothing;
 elsif p_action='report' then
   -- Only an explicit owner click delegates a fixed, read-only objective to the
   -- existing V27 planner. Keep its limits, approval rules, leases and receipts.
   if not exists(select from private.eli_v27_tasks where id=tid and actor=o) then
     if exists(select from private.eli_v27_tasks where actor=o and status in ('working','queued','approval')
        and (objective ~* '(agenda|reservas|citas)' or 'agenda'=any(plan))) then
       raise exception 'Ya hay una consulta de agenda en curso'; end if;
     job:=public.eli_v27_chat(o,'enqueue',tid,'Revisa la agenda de EDDELI y Club ELI de hoy y entrega un informe privado de reservas.',true);
     if job is null or job ? 'error' or job->>'id' is distinct from tid::text then raise exception 'Ejecutor no disponible'; end if;
     event:=jsonb_build_object('action','report','task',tid);
   end if;
 end if;
 if event is not null then
   insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence)
     values(o,d,'v30:event:'||gen_random_uuid(),3,event||jsonb_build_object('at',now()));
   if p_action in ('set','cancel') then
     update private.eli_v29_decisions set result='{"stale":true}' where owner_id=o and day=d and kind='v30:plan';
   end if;
 end if;
 select jsonb_build_object(
   'day',d,'goals',coalesce((select jsonb_agg(to_jsonb(g)-'owner_id' order by g.ends,g.metric)
    from private.eli_v30_goals g where g.owner_id=o and g.ends>=d and g.state='active'),'[]'::jsonb),
   'plan',(select z.evidence||jsonb_build_object('stale',z.result is not null or local_now::time>=time '17:00'
    or not exists(select from private.eli_control_state cs where singleton and cs.measured_at>=now()-interval '35 minutes'
       and cs.metrics->>'agenda_verified'='true' and cs.metrics->>'agenda_day'=d::text))
    from private.eli_v29_decisions z where z.owner_id=o and z.day=d and z.kind='v30:plan'),
   'actions',coalesce((select jsonb_object_agg(z.evidence->>'key',z.result->>'owner_decision') from private.eli_v29_decisions z
      where z.owner_id=o and z.day=d and z.kind like 'v30:action:%'),'{}'::jsonb),
   'results',coalesce((select jsonb_agg(to_jsonb(g)-'owner_id' order by g.ends desc) from (
      select * from private.eli_v30_goals where owner_id=o and state<>'active' order by ends desc,updated_at desc limit 12) g),'[]'::jsonb),
   'report',(select jsonb_build_object('id',id,'state',status,'stages',cursor,'total',cardinality(plan),
       'delivered',report_id is not null) from private.eli_v27_tasks where actor=o and id=tid)
 ) into board;
 return board;
end $$;
revoke all on function public.eli_v30_board(text,jsonb) from public,anon,authenticated;
grant execute on function public.eli_v30_board(text,jsonb) to authenticated;

-- One callback after a successful V29 scan. V30 rolls back independently.
do $attach$
declare src text:=pg_get_functiondef('private.eli_control_collect()'::regprocedure);
 anchor constant text:='    perform private.eli_v29_scan(snap,local_now);';
begin
 if cardinality(string_to_array(src,anchor))<>2 or strpos(src,'eli_v30_cycle(')>0
    or strpos(src,'private.eli_v28_scan(snap)')=0 then raise exception 'Expected V29 monitor'; end if;
 execute replace(src,anchor,anchor||$extra$
    begin
      perform private.eli_v30_cycle(snap,local_now);
    exception when others then
      raise warning 'ELI V30 plan skipped (%)',sqlstate;
    end;$extra$);
end $attach$;
