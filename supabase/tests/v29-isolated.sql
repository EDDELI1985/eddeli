-- Append to the offline fixture with V28.1 patches and V29 already loaded.
-- All dates, IDs and records below are synthetic. Never run on a shared DB.
do $checks$
declare
  o uuid:=private.eli_owner_id(); d date:='2026-12-15'; sun date:='2026-12-20';
  dt date; x uuid; j jsonb; f jsonb; note text; cnt int;
  today date:=(now() at time zone 'America/Havana')::date;
  tasks int:=(select count(*) from cron.job);
begin
  assert o is not null and tasks=8;
  assert not exists(select from pg_proc p where p.pronamespace='private'::regnamespace
    and p.proname like 'eli_v29_%' and (p.prosecdef or has_function_privilege('authenticated',p.oid,'execute')
      or has_function_privilege('anon',p.oid,'execute')));
  assert not has_table_privilege('authenticated','private.eli_v29_decisions','select');
  assert not has_table_privilege('anon','private.eli_v29_days','select');
  assert (select count(*)=2 from pg_class where relnamespace='private'::regnamespace and relname like 'eli_v29_%' and relrowsecurity);
  assert (select count(*)=3 from public.whatseli_contacts);
  raise notice 'PASS private ACL, RLS and three profiles';

  perform set_config('qa.club','on',true);
  perform private.eli_control_collect();
  assert (select metrics->>'agenda_verified'='true' from private.eli_control_state where singleton);
  assert (select count(*)=1 from public.qa_reads);
  assert (select ms=12000 from public.qa_reads limit 1);
  assert (select last_value=1 and is_called from public.qa_v29_hook);
  perform set_config('qa.club','off',true);
  perform private.eli_control_collect();
  assert (select metrics->>'agenda_verified'='false' from private.eli_control_state where singleton);
  assert (select last_value=2 from public.qa_calls);
  assert (select count(*)=tasks from cron.job);
  perform set_config('qa.club','on',true);
  raise notice 'PASS V28.1 monitor, V29 hook, single local read per cycle and outage';
  delete from private.eli_v29_days;
  delete from private.eli_v29_decisions;
  delete from public.whatseli_messages where body like 'ELI V29%';

  insert into public.estudio_reservas(id,fecha,hora,nombre,telefono,servicio,total,creado_en)
   values(gen_random_uuid(),d,'10:00','Ejemplo','51234567','Retoque',1200,now());
  j:=private.eli_booking_evidence(d,d,d+time '09:00',true);
  assert j->>'club_verified'='true';
  j:=jsonb_set(j,array['days',d::text,'available'],'["08:00","10:00","11:00","12:00","12:00"]');
  j:=jsonb_set(j,array['days',d::text,'pending'],'2');
  j:=jsonb_set(j,array['days',d::text,'to_confirm'],'1');
  j:=jsonb_set(j,'{appointments}',(j->'appointments')||jsonb_build_array(
    jsonb_build_object('booking_day',d,'booking_time','09:45','state','requested')));
  j:=jsonb_set(j,'{appointment_total}','2');
  perform private.eli_v29_scan(j||'{"club_verified":false}',d+time '09:00');
  perform private.eli_v29_scan(j||'{"appointment_total":41}',d+time '09:00');
  perform private.eli_v29_scan(jsonb_set(j,array['days',d::text,'pending'],'99'),d+time '09:00');
  perform private.eli_v29_scan(jsonb_set(j,array['days',d::text,'conflicts'],'1'),d+time '11:00');
  perform private.eli_v29_scan(j || jsonb_build_object('days',jsonb_build_object((d-1)::text,j->'days'->(d::text))),d-1+time '20:00');
  assert not exists(select from private.eli_v29_decisions);
  assert not exists(select from private.eli_v29_days);
  raise notice 'PASS offline, truncation, inconsistent counts, conflicts, Monday';

  for i in 0..3 loop
    dt:=d-83+21*i;
    x:=gen_random_uuid();
    insert into public.estudio_reservas(id,fecha,hora,nombre,telefono,servicio,total,creado_en)
     values(x,dt,'09:00','Persona QA',case when i%2=0 then '+53 5555 1212' else '55551212' end,'Retoque',1200,dt);
    assert not exists(select from private.eli_v29_refills(d));
    insert into public.whatseli_service_receipts(reservation_id,recorded_at,amount_cup)
      values(x,(dt+time '11:00') at time zone 'America/Havana',1200);
  end loop;
  assert (select count(*)=1 and min(typical)=21 and min(due)=d+1 from private.eli_v29_refills(d));
  insert into public.estudio_reservas(id,fecha,nombre,telefono,servicio)
    values(gen_random_uuid(),d+1,'Persona QA','55551212','Retoque') returning id into x;
  assert not exists(select from private.eli_v29_refills(d));
  update public.estudio_reservas set fecha=d-5,nombre='Otra QA' where id=x;
  assert not exists(select from private.eli_v29_refills(d));
  update public.estudio_reservas set telefono='51111222' where id=x;
  insert into private.whatseli_club_requests(id,phone,requested_date) values(gen_random_uuid(),'55551212',d+2);
  assert not exists(select from private.eli_v29_refills(d));
  delete from private.whatseli_club_requests where phone='55551212';
  raise notice 'PASS dated receipts, repeat intervals, ambiguous phone and future bookings';

  perform private.eli_v29_scan(j,d+time '09:00');
  perform private.eli_v29_scan(j,d+time '09:15');
  select count(*),max(body) into cnt,note from public.whatseli_messages where body like 'ELI V29%';
  assert cnt=1 and note like '%Urgente%09:45%Importante%21 días%Secundario%11:00, 12:00%';
  assert note not like '%10:00%' and note not like '%5555%' and note not like '%Persona QA%';
  assert not exists(select from public.whatseli_messages where body like 'ELI V29%' and user_id is distinct from o);
  assert (select count(distinct priority)=3 from private.eli_v29_decisions where day=d);
  j:=jsonb_set(j,'{appointments,1,booking_time}','"15:15"');
  perform private.eli_v29_scan(j,d+time '14:00');
  perform private.eli_v29_scan(j,d+time '14:15');
  assert (select count(*)=1 from public.whatseli_messages where body like 'ELI V29%15:15%');
  assert (select count(*)=2 from public.whatseli_messages where body like 'ELI V29%');
  perform private.eli_v29_scan(j||'{"appointment_total":41}',d+time '20:00');
  perform private.eli_v29_scan(jsonb_set(j,array['days',d::text,'conflicts'],'1'),d+time '20:00');
  perform private.eli_v29_scan(jsonb_set(j,'{appointments,1,state}','"done"'),d+time '20:00');
  assert not exists(select from private.eli_v29_days);
  raise notice 'PASS later urgent request, independent deduplication and untrusted history excluded';
  perform private.eli_v29_scan(j,d+time '20:00');
  perform private.eli_v29_scan(j,d+time '20:15');
  assert (select count(*)=1 from private.eli_v29_days);
  assert exists(select from private.eli_v29_decisions where kind='slots' and result->>'occupied_at_cutoff'='false');
  assert private.eli_v29_week(o,sun) is null;
  raise notice 'PASS order, privacy, deduplication, available slots, outcome and insufficient history';

  insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence,result)
    select o,d-i,'slots',3,'{}','{"occupied_at_cutoff":false}' from generate_series(2,3) i;
  f:=private.eli_booking_evidence(d+1,d+1,d+1+time '09:00',true);
  f:=jsonb_set(f,array['days',(d+1)::text,'available'],'["14:00"]');
  perform private.eli_v29_scan(f,d+1+time '09:00');
  assert exists(select from public.whatseli_messages where body like 'ELI V29%14:00%Autocrítica%');
  assert (select count(*)=1 from private.eli_v29_decisions where kind='refill');
  raise notice 'PASS recommendations adapt to slot outcomes and avoid duplicate follow-up';

  -- Six weeks with 36, 30, 24, 18, 12 and 6 reservations.
  delete from private.eli_v29_days;
  insert into private.eli_v29_days select o,sun-i,'20:00',1+i/7 from generate_series(1,41) i
    where extract(isodow from sun-i)<>1;
  assert private.eli_v29_week(o,sun) is null;
  f:=private.eli_booking_evidence(sun,sun,sun+time '20:00',true);
  f:=jsonb_set(f,array['days',sun::text,'reserved'],'1');
  f:=jsonb_set(f,array['days',sun::text,'confirmed'],'1');
  f:=jsonb_set(f,array['days',sun::text,'pending'],'1');
  f:=f||jsonb_build_object('appointment_total',1,'appointments',jsonb_build_array(
    jsonb_build_object('booking_day',sun,'booking_time','12:00','state','booked')));
  perform private.eli_v29_scan(f,sun+time '20:00');
  assert exists(select from private.eli_v29_decisions where day=sun and kind='week' and
    evidence->>'forecast'='3' and evidence->>'change_pct'='-75' and evidence->>'text' like '%Hecho%Predicción%Propuesta%');
  insert into private.eli_v29_days select o,sun+i,'20:00',1 from generate_series(2,7) i;
  perform private.eli_v29_review(o,sun+7,'[]',true);
  assert exists(select from private.eli_v29_decisions where day=sun and kind='week'
     and result='{"actual":6,"error":3,"baseline_error":0}'::jsonb);
  assert private.eli_v29_week(o,sun+7)->>'forecast' is not null;
  insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence,result)
    values(o,sun-7,'week',2,'{}','{"error":4,"baseline_error":1}');
  assert private.eli_v29_week(o,sun+7)->>'forecast' is null;
  assert private.eli_v29_week(o,sun+7)->>'text' like '%Autocrítica%';
  update private.eli_v29_days set reserved=2;
  assert private.eli_v29_week(o,sun+7) is null;
  raise notice 'PASS weekly change, projection, actual errors, learned pause and flat history';

  -- Force a V29-only failure, verify V28 still completes and stays verified.
  create or replace function private.eli_v29_scan(snap jsonb,local_now timestamp) returns void
    language plpgsql set search_path='' as $broken$begin raise exception 'isolated failure'; end$broken$;
  perform private.eli_control_collect();
  assert (select metrics->>'agenda_verified'='true' from private.eli_control_state where singleton);
  assert not exists(select from public.whatseli_messages where body like 'ELI V29%' and user_id is distinct from o);
  assert (select count(*)=tasks from cron.job);
  raise notice 'PASS V28 survives V29 failure, no additional jobs or messages to other accounts';
end $checks$;
rollback;
