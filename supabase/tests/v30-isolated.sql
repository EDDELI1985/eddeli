-- Only for disposable PostgreSQL inside the rollback-only V29 fixture.
do $checks$
declare
 o uuid:=auth.uid(); person uuid; h text; cfg jsonb; board jsonb; snap jsonb; plan jsonb;
 t date:=(now() at time zone 'America/Havana')::date; d date:='2026-12-15';
 tid uuid; g uuid; j jsonb; e jsonb; k int; jobs int:=(select count(*) from cron.job);
begin
 assert private.eli_owner_id()=o;
 assert not has_function_privilege('anon','public.eli_v30_board(text,jsonb)','execute');
 assert has_function_privilege('authenticated','public.eli_v30_board(text,jsonb)','execute');
 assert not has_table_privilege('authenticated','private.eli_v30_goals','select,update,insert,delete');
 assert not has_function_privilege('authenticated','private.eli_v30_cycle(jsonb,timestamp)','execute');
 assert (select relrowsecurity from pg_class where oid='private.eli_v30_goals'::regclass);
 for person in select id from auth.users where id<>o loop
   perform set_config('qa.actor',person::text,true);
   foreach h in array array['read','set','cancel','done','skip','report'] loop
     begin perform public.eli_v30_board(h,jsonb_build_object('day',t));
       raise exception 'unexpected access'; exception when insufficient_privilege then null; end;
   end loop;
 end loop;
 perform set_config('qa.actor',o::text,true);
 raise notice 'PASS owner isolation, roles, private helpers and RLS';

 foreach h in array array['day','week','month'] loop
   if h='day' and extract(isodow from t)=1 then continue; end if;
   cfg:=jsonb_build_object('horizon',h,'metric','reserved','target',4,'day',t);
   board:=public.eli_v30_board('set',cfg);
   board:=public.eli_v30_board('set',cfg);
   assert (select count(*)=1 from private.eli_v30_goals where horizon=h and target=4
     and starts=date_trunc(h,t::timestamp)::date and t between starts and ends);
   perform public.eli_v30_board('set',cfg||'{"target":5}');
   select id into g from private.eli_v30_goals where horizon=h and target=5;
   assert g is not null;
   board:=public.eli_v30_board('cancel',jsonb_build_object('id',g,'day',t));
   assert not exists(select from private.eli_v30_goals where id=g and state='active');
 end loop;
 assert jsonb_array_length(board->'goals')=0;
 begin perform public.eli_v30_board('set',cfg||'{"target":0}');raise exception 'zero accepted';
 exception when invalid_parameter_value then null; end;
 begin perform public.eli_v30_board('set',cfg||'{"metric":"sql"}');raise exception 'metric accepted';
 exception when invalid_parameter_value then null; end;
 assert not exists(select from private.eli_v27_tasks);
 raise notice 'PASS owner create, edit, duplicate, cancel, validation and no implicit task';

 insert into private.eli_v27_tasks(id,actor,objective) values(gen_random_uuid(),o,'agenda');
 begin perform public.eli_v30_board('report',jsonb_build_object('day',t));raise exception 'duplicate read';
 exception when raise_exception then assert sqlerrm like 'Ya hay%'; end;
 delete from private.eli_v27_tasks;
 board:=public.eli_v30_board('report',jsonb_build_object('day',t));
 tid:=(board#>>'{report,id}')::uuid;
 assert tid is not null and board#>>'{report,state}'='queued';
 perform public.eli_v30_board('report',jsonb_build_object('day',t));
 assert (select count(*)=1 from private.eli_v27_tasks);
 j:=public.eli_v27_worker('claim');
 assert (j->>'id')::uuid=tid;
 -- Fixed planner output, no calls to an external model or external Club.
 perform public.eli_v27_worker('plan',tid,(j->>'lease')::uuid,'["agenda"]');
 j:=public.eli_v27_worker('claim');
 e:=public.eli_v27_worker('internal',tid,(j->>'lease')::uuid);
 assert e->>'club_verified'='true';
 perform public.eli_v27_worker('evidence',tid,(j->>'lease')::uuid,e);
 j:=public.eli_v27_worker('claim');
 perform public.eli_v27_worker('report',tid,(j->>'lease')::uuid,to_jsonb('Agenda QA '||tid));
 board:=public.eli_v30_board();
 assert board#>>'{report,state}'='completed' and board#>>'{report,delivered}'='true';
 assert (select count(*)=1 from public.whatseli_messages where user_id=o and body='Agenda QA '||tid);
 raise notice 'PASS V27 executor, active work deduplication, checkpoint, evidence and owner report';

 delete from private.eli_v30_goals;
 select last_value into k from public.qa_calls;
 perform private.eli_control_collect();
 assert (select last_value=k+1 from public.qa_calls);
 assert (select count(*)=jobs from cron.job);
 assert (select metrics->>'agenda_verified'='true' from private.eli_control_state where singleton);
 assert cardinality(string_to_array(pg_get_functiondef('private.eli_control_collect()'::regprocedure),
    'perform private.eli_v30_cycle(snap,local_now);'))=2;
 delete from private.eli_v29_days;
 delete from private.eli_v29_decisions;
 delete from private.eli_admin_memory;
 delete from public.whatseli_messages;
 raise notice 'PASS monitor retains one read, one V30 callback and same cron set';

 insert into private.eli_v30_goals(owner_id,horizon,metric,starts,ends,target) values
   (o,'day','reserved',d,d,4),(o,'week','reserved',d-1,d+5,12),
   (o,'month','completed',date '2026-12-01',date '2026-12-31',25);
 snap:=private.eli_booking_evidence(d,d,d+time '09:00',true);
 snap:=jsonb_set(snap,array['days',d::text,'available'],'["10:00","16:00"]');
 snap:=jsonb_set(snap,array['days',d::text,'pending'],'1');
 snap:=jsonb_set(snap,array['days',d::text,'to_confirm'],'1');
 snap:=snap||jsonb_build_object('appointment_total',1,'appointments',jsonb_build_array(
    jsonb_build_object('booking_day',d,'booking_time','11:30','state','requested')));
 perform private.eli_v29_scan(snap,d+time '09:00');
 perform private.eli_v30_cycle(snap,d+time '09:00');
 perform private.eli_v30_cycle(snap,d+time '09:15');
 select evidence into plan from private.eli_v29_decisions where day=d and kind='v30:plan';
 assert plan->>'goal' like '%diaria%Faltan 4.%' and plan#>>'{tasks,0,key}'='confirm';
 assert plan#>>'{tasks,1,key}'='offer' and plan#>>'{tasks,1,text}' like '%16:00%';
 assert (select progress->>'pace'='2' from private.eli_v30_goals where horizon='week');
 assert (select (progress->>'missing')::int>0 and progress->>'gap' is null from private.eli_v30_goals where horizon='month');
 assert (select count(*)=1 from public.whatseli_messages where body like 'ELI V30%' and user_id=o);
 assert not exists(select from public.whatseli_messages where user_id<>o);
 assert (select count(*)=1 from private.eli_v27_tasks);
 raise notice 'PASS calendar pacing, overlapping goals, urgency and private commercial draft';
 perform private.eli_v30_cycle(snap||'{"club_verified":false}',d+time '09:30');
 assert exists(select from private.eli_v29_decisions where kind='v30:plan' and result->>'stale'='true');
 insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence,result)
    values(o,d,'v30:action:confirm',1,plan#>'{tasks,0}','{"owner_decision":"done"}');
 update private.eli_v29_decisions set evidence=evidence||'{"misses":3}' where day=d and kind='slots';
 insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence)
   values(o,d,'refill',2,'{"refs":["synthetic"]}');
 insert into private.eli_v27_tasks(id,actor,objective,status) select gen_random_uuid(),o,'QA','queued' from generate_series(1,3);
 insert into private.eli_admin_memory(owner_id,request_id,note,kind,diagnostic_state,incident_service,incident_start)
 values(o,gen_random_uuid(),'Synthetic pending incident','task','verified','V28/QA',now());
 perform private.eli_v30_cycle(snap,d+time '10:00');
 select evidence into plan from private.eli_v29_decisions where day=d and kind='v30:plan';
 assert jsonb_array_length(plan->'tasks')=2 and plan#>>'{tasks,0,key}'='admin' and plan#>>'{tasks,1,key}'='loyalty';
 assert (select count(*)=1 from public.whatseli_messages where body like 'ELI V30%');
 assert (select count(*)>=2 from private.eli_v29_decisions where kind like 'v30:version:%');
 raise notice 'PASS adaptive strategy, admin proposal, work cap, memory and stale protection';

 perform private.eli_v29_scan(snap,d+time '20:00');
 perform private.eli_v30_cycle(snap,d+time '20:00');
 assert (select state='missed' and progress->>'observed'='0' from private.eli_v30_goals where horizon='day');
 assert exists(select from private.eli_v29_decisions where kind='v30:action:confirm'
     and result->>'owner_decision'='done' and result->>'unconfirmed'='1');
 insert into private.eli_v29_days select o,d+i,'20:00',3 from generate_series(1,5) i;
 perform private.eli_v30_measure(o,d+5,null);
 assert (select state='met' and progress->>'observed'='15' from private.eli_v30_goals where horizon='week');
 perform private.eli_v30_measure(o,'2026-12-31',null);
 assert (select state='unknown' and progress->>'gap' is null from private.eli_v30_goals where horizon='month');
 assert (select count(*)=3 from private.eli_v29_decisions where kind like 'v30:evaluation:%');
 raise notice 'PASS goal outcomes met, missed and unknown. Owner actions are not proof';

 create or replace function private.eli_v30_cycle(snap jsonb,local_now timestamp) returns void
    language plpgsql set search_path='' as $broken$begin raise exception 'QA failure'; end$broken$;
 perform private.eli_control_collect();
 assert (select metrics->>'agenda_verified'='true' from private.eli_control_state where singleton);
 assert (select count(*)=jobs from cron.job);
 raise notice 'PASS V29 remains available if V30 fails';
end $checks$;
rollback;
