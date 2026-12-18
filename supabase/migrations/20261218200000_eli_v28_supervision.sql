-- Apply after the Club migration. No schedule edits.
do $change$
declare f text := pg_get_functiondef('private.eli_booking_evidence(date,date,timestamp without time zone,boolean)'::regprocedure);
begin
 if strpos(f,$before$  ), created as ($before$)=0 then raise exception 'Unexpected baseline: eli_booking_evidence'; end if;
 f:=replace(f,$before$  ), created as ($before$,$after$  ), cancelled as (
    select coalesce(b.id,c.booking_id) id,c.appointment_day as scheduled_day,
      (c.cancelled_at at time zone 'America/Havana')::date as recorded_day
    from private.eli_agenda_cancellations c
    left join private.whatseli_club_requests b on b.eli_reservation_id=c.booking_id
    where c.appointment_day between p_from and p_to or
      (c.cancelled_at>=p_from::timestamp at time zone 'America/Havana' and
       c.cancelled_at<(p_to+1)::timestamp at time zone 'America/Havana')
    union
    select h.id,h.day,h.recorded from jsonb_to_recordset(coalesce(snapshot->'cancelled','[]')) h(id uuid,day date,recorded date)
  ), created as ($after$);
 if strpos(f,$before$select d.report_day,$before$)=0 then raise exception 'Unexpected baseline: eli_booking_evidence'; end if;
 f:=replace(f,$before$select d.report_day,$before$,$after$select d.report_day,
      count(*) filter(where u.state='booked') as confirmed,
      (select count(*) from (select z.booking_time from unified z
         where z.booking_day=d.report_day and z.state in ('booked','done') and z.booking_time is not null
         group by z.booking_time having count(distinct z.id)>1) conflicts) as conflicts,
      case when snapshot->>'calendar_version'='28' and jsonb_typeof(snapshot->'available'->(d.report_day::text))='array' then
        coalesce((select jsonb_agg(slot order by slot) from jsonb_array_elements_text(snapshot->'available'->(d.report_day::text)) s(slot)
          where d.report_day+slot::time>p_now and extract(isodow from d.report_day)<>1 and not exists(
            select 1 from unified z where z.booking_day=d.report_day and z.booking_time=slot::time
            and z.state in ('booked','done','requested'))),'[]'::jsonb) end as available,
      (select count(distinct c.id) from cancelled c where c.scheduled_day=d.report_day
        and not exists(select 1 from unified z where z.id=c.id or exists(
          select 1 from private.whatseli_club_requests b where b.id=c.id and b.eli_reservation_id=z.id))) as cancelled,
      snapshot->>'calendar_since' as calendar_since,$after$);
 if strpos(f,$before$        'scheduled',(select count(*) from private.eli_agenda_cancellations c
          where c.appointment_day=report_day
            and not exists(select 1 from public.estudio_reservas r where r.id=c.booking_id)),
        'recorded',(select count(*) from private.eli_agenda_cancellations c
          where c.cancelled_at >= report_day::timestamp at time zone 'America/Havana'
            and c.cancelled_at < (report_day+1)::timestamp at time zone 'America/Havana'))) from days),
$before$)=0 then raise exception 'Unexpected baseline: eli_booking_evidence'; end if;
 f:=replace(f,$before$        'scheduled',(select count(*) from private.eli_agenda_cancellations c
          where c.appointment_day=report_day
            and not exists(select 1 from public.estudio_reservas r where r.id=c.booking_id)),
        'recorded',(select count(*) from private.eli_agenda_cancellations c
          where c.cancelled_at >= report_day::timestamp at time zone 'America/Havana'
            and c.cancelled_at < (report_day+1)::timestamp at time zone 'America/Havana'))) from days),
$before$,$after$        'scheduled',(select cancelled from stats s where s.report_day=days.report_day),
        'recorded',(select count(distinct c.id) from cancelled c where c.recorded_day=days.report_day),
        'club_since',snapshot->>'calendar_since')) from days),
$after$);
 if strpos(f,$before$'appointments',coalesce$before$)=0 then raise exception 'Unexpected baseline: eli_booking_evidence'; end if;
 f:=replace(f,$before$'appointments',coalesce$before$,$after$'upcoming',coalesce((select jsonb_agg(jsonb_build_object('id',id,'fecha',booking_day,'hora',booking_time,'servicio',service))
         from unified where state='booked' and booking_day+booking_time>p_now and booking_day+booking_time<=p_now+interval '2 hours'),'[]'::jsonb),
      'appointments',coalesce$after$);
 execute f;
end $change$;
create function private.eli_v28_line(d jsonb) returns text language sql immutable set search_path='' as $$
 select case when d is null then 'Agenda sin verificar.' else
 format('EDDELI y Club ELI · %s programadas, %s confirmadas aún sin realizar, %s realizadas. %s pendientes, incluidas %s por confirmar. Cancelaciones registradas para la fecha · %s. %s Horas libres en Cuba · %s.',
 d->>'reserved',d->>'confirmed',d->>'completed',d->>'pending',d->>'to_confirm',d->>'cancelled',
 case when d->>'calendar_since' is null then 'Historial del Club sin verificar.' else 'Club desde '||left(d->>'calendar_since',10)||'.' end,
 case when jsonb_typeof(d->'available')='array' then coalesce((select string_agg(h,', ') from jsonb_array_elements_text(d->'available') s(h)),'ninguna') else 'sin verificar' end) end
$$;
revoke all on function private.eli_v28_line(jsonb) from public,anon,authenticated;
do $change$
declare f text := pg_get_functiondef('private.whatseli_send_staff_reminders(timestamp with time zone)'::regprocedure);
begin
 if strpos(f,$before$declare sent_count$before$)=0 then raise exception 'Unexpected baseline: whatseli_send_staff_reminders'; end if;
 f:=replace(f,$before$declare sent_count$before$,$after$declare snap jsonb; today jsonb;
declare sent_count$after$);
 if strpos(f,$before$ select count(*),count(c.reservation_id),count(*) filter(where c.reservation_id is null and r.hora<local_now::time),coalesce(sum(c.amount_cup),0) into total_count,done_count,due_count,income from public.estudio_reservas r left join public.whatseli_service_receipts c on c.reservation_id=r.id where r.fecha=local_now::date;
 select count(*) into tomorrow_count from public.estudio_reservas where fecha=local_now::date+1;
 summary:=format('En la agenda de hoy veo %s citas registradas, %s servicios con cobro registrado y %s CUP anotados.',total_count,done_count,income);
$before$)=0 then raise exception 'Unexpected baseline: whatseli_send_staff_reminders'; end if;
 f:=replace(f,$before$ select count(*),count(c.reservation_id),count(*) filter(where c.reservation_id is null and r.hora<local_now::time),coalesce(sum(c.amount_cup),0) into total_count,done_count,due_count,income from public.estudio_reservas r left join public.whatseli_service_receipts c on c.reservation_id=r.id where r.fecha=local_now::date;
 select count(*) into tomorrow_count from public.estudio_reservas where fecha=local_now::date+1;
 summary:=format('En la agenda de hoy veo %s citas registradas, %s servicios con cobro registrado y %s CUP anotados.',total_count,done_count,income);
$before$,$after$ if not exists(select 1 from private.whatseli_staff_reminders s
    where s.enabled and local_hour=any(s.hours) and not exists(
     select 1 from public.whatseli_messages m where m.user_id=s.user_id and m.sender='eli'
      and m.request_id=md5('whatseli-staff-reminder-v1:'||s.user_id::text||':'||local_now::date::text||':'||local_hour::text)::uuid)) then return 0; end if;
 snap:=private.eli_booking_evidence(local_now::date,local_now::date+1,local_now,true);
 today:=snap->'days'->(local_now::date::text);
 if snap->'club_verified'='true'::jsonb then
  due_count:=(today->>'past_pending')::integer;
  tomorrow_count:=(snap->'days'->((local_now::date+1)::text)->>'reserved')::integer;
  summary:=private.eli_v28_line(today)||format(' Cobros con importe registrado · %s CUP.',today->>'paid');
 else
  summary:='Agenda incompleta. No se pudo verificar el Club. Consulta la agenda antes de confirmar horarios.';
 end if;
$after$);
 if strpos(f,$before$when 17 then format$before$)=0 then raise exception 'Unexpected baseline: whatseli_send_staff_reminders'; end if;
 f:=replace(f,$before$when 17 then format$before$,$after$when 17 then case when tomorrow_count is null then 'Agenda de mañana sin verificar.' else format$after$);
 if strpos(f,$before$tomorrow_count) else$before$)=0 then raise exception 'Unexpected baseline: whatseli_send_staff_reminders'; end if;
 f:=replace(f,$before$tomorrow_count) else$before$,$after$tomorrow_count) end else$after$);
 if strpos(f,$before$sin constancia de cobro$before$)=0 then raise exception 'Unexpected baseline: whatseli_send_staff_reminders'; end if;
 f:=replace(f,$before$sin constancia de cobro$before$,$after$sin realización registrada$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('private.eli_send_daily_booking_report(boolean)'::regprocedure);
begin
 if strpos(f,$before$  message_key :=$before$)=0 then raise exception 'Unexpected baseline: eli_send_daily_booking_report'; end if;
 f:=replace(f,$before$  message_key :=$before$,$after$  declare snap jsonb:=private.eli_booking_evidence(report_day,report_day,local_now,true);
  begin
    message_body:=message_body||E'\n'||case when snap->'club_verified'='true'::jsonb then
       private.eli_v28_line(snap->'days'->(report_day::text)) else 'Agenda parcial. Club sin verificar.' end;
  end;
  message_key :=$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('public.eli_v27_worker(text,uuid,uuid,jsonb)'::regprocedure);
begin
 if strpos(f,$before$'to_confirm',daily->'to_confirm','club_verified',true$before$)=0 then raise exception 'Unexpected baseline: eli_v27_worker'; end if;
 f:=replace(f,$before$'to_confirm',daily->'to_confirm','club_verified',true$before$,$after$'to_confirm',daily->'to_confirm','club_verified',true,'confirmed',daily->'confirmed',
      'cancelled',daily->'cancelled','calendar_since',daily->'calendar_since','available',daily->'available','conflicts',daily->'conflicts'$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('private.eli_investigate_plan(text)'::regprocedure);
begin
 if strpos(f,$before$pending>0$before$)=0 then raise exception 'Unexpected baseline: eli_investigate_plan'; end if;
 f:=replace(f,$before$pending>0$before$,$after$pending>delivered$after$);
 if strpos(f,$before$ STABLE
$before$)=0 then raise exception 'Unexpected baseline: eli_investigate_plan'; end if;
 f:=replace(f,$before$ STABLE
$before$,$after$ VOLATILE
$after$);
 if strpos(f,$before$declare report jsonb;$before$)=0 then raise exception 'Unexpected baseline: eli_investigate_plan'; end if;
 f:=replace(f,$before$declare report jsonb;$before$,$after$declare snap jsonb; day_cuba date:=(now() at time zone 'America/Havana')::date; report jsonb;$after$);
 if strpos(f,$before$when 'agenda' then$before$)=0 then raise exception 'Unexpected baseline: eli_investigate_plan'; end if;
 f:=replace(f,$before$when 'agenda' then$before$,$after$when 'agenda' then
  snap:=private.eli_booking_evidence(day_cuba,day_cuba,now() at time zone 'America/Havana',true);$after$);
 if strpos(f,$before$(select count(*) from public.estudio_reservas where fecha=(now() at time zone 'America/Havana')::date)$before$)=0 then raise exception 'Unexpected baseline: eli_investigate_plan'; end if;
 f:=replace(f,$before$(select count(*) from public.estudio_reservas where fecha=(now() at time zone 'America/Havana')::date)$before$,$after$case when snap->'club_verified'='true'::jsonb then snap->'days'->(day_cuba::text)->'reserved' end,
   'Club verificado',snap->'club_verified'$after$);
 execute f;
end $change$;
-- Internal calls only. Existing cron supplies identity; no user-supplied command or SQL.
create function private.eli_v28_observe(k text, bad boolean, proof text, remedy text, restricted boolean default true,
 priority text default 'Alta', action_taken text default 'Diagnóstico registrado') returns void
 language plpgsql set search_path='' as $$
declare
 o uuid:=private.eli_owner_id(); t private.eli_admin_memory%rowtype;
 previous jsonb; previous_count int; result jsonb; sent boolean; ref uuid;
begin
 if o is null or bad is null then return; end if;
 perform pg_advisory_xact_lock(hashtextextended('v28:'||k,0));
 select * into t from private.eli_admin_memory where owner_id=o and incident_service='V28/'||k
    and archived_at is null and completed_at is null order by created_at desc limit 1 for update;
 if not bad then
   if t.request_id is not null then
     update private.eli_admin_memory set completed_at=clock_timestamp(),diagnostic_checked_at=clock_timestamp(),
       diagnostic_evidence=diagnostic_evidence||jsonb_build_object('outcome','Señal ausente en comprobación posterior',
       'verification',proof,'approval',false,'checked',clock_timestamp())
     where request_id=t.request_id and owner_id=o;
   end if;
   return;
 end if;
 if t.request_id is not null then
   if t.diagnostic_evidence->>'importance' is distinct from priority or t.diagnostic_evidence->>'approval' is distinct from restricted::text then
    perform private.eli_send_private_notice('v28-change:'||t.request_id||':'||priority||':'||restricted::text,
      format('ELI · %s · %s. %s. %s. %s. %s',priority,k,proof,action_taken,remedy,
      case when restricted then 'Dairovis, autoriza antes de intervenir.' else 'Seguimiento automático.' end));
   end if;
   if t.diagnostic_evidence->>'latest' is distinct from proof or t.diagnostic_evidence->>'approval' is distinct from restricted::text then
    update private.eli_admin_memory set diagnostic_checked_at=clock_timestamp(),
      diagnostic_evidence=diagnostic_evidence||jsonb_build_object('latest',proof,'approval',restricted,'importance',priority,'action',action_taken,'proposal',remedy)
     where owner_id=o and request_id=t.request_id;
   end if;
   return;
 end if;
 -- Retrieve the last disposition before making a decision. Never replay a privileged action.
 select count(*) into previous_count from private.eli_admin_memory
    where owner_id=o and incident_service in (k,'V28/'||k) and archived_at is null;
 select diagnostic_evidence into previous from private.eli_admin_memory where owner_id=o
    and incident_service='V28/'||k and archived_at is null order by incident_start desc limit 1;
 if previous->>'outcome'='Señal ausente en comprobación posterior' and previous->>'proof'=proof then
   remedy:='Reincidencia. Revisar la respuesta anterior antes de intervenir. '||remedy;
 end if;
 ref:=gen_random_uuid();
 result:=jsonb_build_object('proof',proof,'latest',proof,'importance',priority,'action',action_taken,
    'prior',previous_count,'prior_result',previous->>'outcome','prior_action',previous->>'action',
    'risk',case when restricted then 'Cambiar datos o servicios exige autorización' else 'Solo lectura y recuperación acotada' end,
    'alternative','Mantener la observación sin alterar datos ni permisos','proposal',remedy,
    'approval',restricted,'outcome','En seguimiento','checked',clock_timestamp());
 if not exists(select 1 from private.eli_admin_memory where owner_id=o and incident_service='V28/'||k
    and diagnostic_evidence->>'notified'='true' and created_at>now()-interval '6 hours' and
        diagnostic_evidence->>'importance'=priority) then
   sent:=private.eli_send_private_notice('v28:'||ref,format(E'ELI · %s · %s\nEvidencia · %s\nAntecedentes · %s\nAcción · %s\nPropuesta · %s\n%s',
     priority,k,proof,previous_count,action_taken,remedy,case when restricted then
       'Dairovis, se necesita tu autorización específica antes de intervenir. No se aplicaron cambios restringidos.'
       else 'Seguimiento automático sin cambios de permisos.' end));
 else sent:=false; end if;
 insert into private.eli_admin_memory(owner_id,request_id,note,kind,diagnostic_state,incident_service,incident_start,diagnostic_checked_at,diagnostic_evidence)
 values(o,ref,left(k||' · '||proof,700),'task','verified','V28/'||k,clock_timestamp(),clock_timestamp(),result||jsonb_build_object('notified',sent));
end $$;
revoke all on function private.eli_v28_observe(text,boolean,text,text,boolean,text,text) from public,anon,authenticated;

create function private.eli_v28_scan(snap jsonb) returns void language plpgsql set search_path='' as $$
declare
 o uuid:=private.eli_owner_id(); today date:=(now() at time zone 'America/Havana')::date;
 a jsonb:=snap->'days'->(today::text); verified boolean:=coalesce(snap->'club_verified'='true'::jsonb and a is not null,false);
 r record; n int; jobs text; repaired integer:=0;
begin
 if o is null or not pg_try_advisory_xact_lock(60173828) then return; end if;
 perform private.eli_v28_observe('Club · agenda',not verified,
   case when verified then 'Club y EDDELI consultados' else 'Respuesta del Club ausente o incompleta' end,
   'Comprobar el enlace y su autorización. No interpretar la falta de respuesta como cero reservas.');
 if verified then
   perform private.eli_v28_observe('Agenda · coincidencias',(a->>'conflicts')::int>0,
     format('%s horarios con reservas distintas tras cruzar referencias',(a->>'conflicts')),
     'Contrastar referencias y servicios. Una coincidencia de horario no demuestra duplicidad.');
   perform private.eli_v28_observe('Agenda · coherencia',
     (a->>'reserved')::int<>(a->>'confirmed')::int+(a->>'completed')::int or
     (a->>'pending')::int<>(a->>'confirmed')::int+(a->>'to_confirm')::int,
     format('Programadas %s, confirmadas %s, realizadas %s, pendientes %s, por confirmar %s',a->>'reserved',a->>'confirmed',a->>'completed',a->>'pending',a->>'to_confirm'),
     'Revisar el cruce entre la agenda y el Club antes de emitir una corrección.');
 end if;
 select string_agg(j.name||' ('||case when not coalesce(c.active,false) then 'inactiva o ausente'
    when d.status='failed' then 'fallida' else 'sin ejecución reciente' end||')',', ' order by j.name)
 into jobs from (values ('eli-control-monitor',40),('eli-diagnostic-tasks',16),('whatseli-push-dispatch',6),
 ('eli-v27-tasks',6),('whatseli-staff-reminders',25),('whatseli-agenda-checkin',25),('eli-gift-card-private-notices',6),
 ('eli-private-whatseli-notices',16)) j(name,minutes)
 left join cron.job c on c.jobname=j.name
 left join lateral(select status,start_time from cron.job_run_details d where d.jobid=c.jobid order by runid desc limit 1)d on true
 where not coalesce(c.active,false) or d.status='failed' or d.start_time is null or d.start_time<now()-j.minutes*interval '1 minute';
 perform private.eli_v28_observe('Automatizaciones',jobs is not null,coalesce(jobs,'Ocho tareas con actividad reciente'),
   'Consultar la última ejecución. Para reactivar una tarea se requiere confirmar su nombre y alcance.');
 -- At most two expired leases per monitor pass, only the current owner. Preserve attempts and checkpoints.
 for r in select id,cursor,attempts from private.eli_v27_tasks where actor=o and status='working' and attempts<3
    and lease_until<now()-interval '2 minutes' and created_at>now()-interval '24 hours'
    order by lease_until limit 2 for update skip locked loop
   update private.eli_v27_tasks set status='queued',lease=null,lease_until=null,ready_at=now(),updated_at=now(),
    last_error='temporary' where id=r.id and actor=o and status='working' and lease_until<now();
   if found and exists(select 1 from private.eli_v27_tasks where id=r.id and actor=o and status='queued'
       and cursor=r.cursor and attempts=r.attempts and lease is null) then
    repaired:=repaired+1;
    insert into private.eli_control_audit(actor,action) values(o,'V28 · recuperación autorizada de tarea propia '||r.id||' · reencolada y verificada en etapa '||r.cursor);
   end if;
 end loop;
 select count(*) into n from private.eli_v27_tasks where actor=o and
   ((status='queued' and ready_at<now()-interval '4 minutes') or (status='working' and lease_until<now()-interval '2 minutes'));
 perform private.eli_v28_observe('Ejecución de ELI',n>0 or repaired>0,format('%s detenidas, %s reencoladas con progreso conservado',n,repaired),
   'Verificar el próximo avance. No reiniciar etapas ya verificadas.',n>0,'Alta',case when repaired>0 then 'Recuperación local verificada. Resultado final pendiente' else 'Revisión de la cola' end);
 select count(*) into n from private.eli_v27_tasks t where actor=o and status='completed' and updated_at>=now()-interval '24 hours'
 and (cursor<>cardinality(plan) or cursor=0 or jsonb_array_length(evidence)<>cursor or
    not exists(select 1 from public.whatseli_messages m where m.user_id=o and m.sender='eli' and m.request_id=t.report_id
      and strpos(m.body,t.id::text)>0 and not exists(select 1 from jsonb_array_elements(t.evidence) with ordinality e(obj,i)
      where e.obj->>'tool' is distinct from t.plan[e.i::int] or e.obj->>'checked_at' is null or
      case e.obj->>'tool' when 'github' then coalesce(strpos(m.body,e.obj->'data'->>'sha'),0)=0
      when 'academia' then coalesce(strpos(m.body,(e.obj->'data'->>'courses')||' cursos y '||(e.obj->'data'->>'enrollments')||' matrículas'),0)=0
      when 'agenda' then coalesce(strpos(m.body,(e.obj->'data'->>'pending')||' pendientes, '||(e.obj->'data'->>'to_confirm')||' por confirmar, '||(e.obj->'data'->>'completed')||' realizadas'),0)=0
      else true end)));
 perform private.eli_v28_observe('Informes de tareas',n>0,n||' informes ausentes o incompatibles con sus evidencias en 24 h',
   'Comparar el informe con su evidencia original y comprobar si se vació el chat antes de reenviar.');
 select count(*) into n from private.whatseli_push_devices where pending>delivered and failures>0 and updated_at>now()-interval '90 days';
 perform private.eli_v28_observe('WhatsEli · avisos',n>0,n||' dispositivos con fallos y entregas pendientes',
   'Revisar suscripción y próximo intento. No forzar un reenvío duplicado.');
 select count(*) into n from private.eli_gift_notice_outbox where next_attempt<now()-interval '10 minutes';
 perform private.eli_v28_observe('Gift Card',n>0,n||' avisos vencidos hace más de 10 minutos',
   'Comprobar el despachador sin cambiar saldos ni emitir tarjetas.');
 select count(*) into n from public.courses c where c.published and not exists(select 1 from public.academy_modules m where m.course_id=c.id and m.published);
 perform private.eli_v28_observe('Academia',n>0,n||' cursos publicados sin módulos publicados',
    'Revisar el contenido y pedir permiso para cambiar la publicación.');
 select count(*) into n from private.eli_v27_tasks where actor=o and updated_at>now()-interval '1 hour' and last_error in ('permission','configuration');
 perform private.eli_v28_observe('Permisos y configuración',n>0,n||' tareas con error de acceso o configuración en la última hora',
   'Verificar identidad y permisos actuales. No conceder permisos automáticamente.');
 select count(*) into n from private.eli_admin_memory where owner_id=o and diagnostic_state='blocked' and archived_at is null and completed_at is null;
 perform private.eli_v28_observe('Diagnósticos bloqueados',n>0,n||' investigaciones bloqueadas',
   'Comprobar el código de error y autorizar solo un reintento transitorio por identificador.');
end $$;
revoke all on function private.eli_v28_scan(jsonb) from public,anon,authenticated;
-- Preserve the existing single BEFORE/AFTER trigger pair. Investigate on a confirmed change only.
create or replace function private.eli_control_notify_incident() returns trigger language plpgsql set search_path='' as $$
begin
 new.consecutive_failures:=case when new.healthy is false then least(coalesce(old.consecutive_failures,0)+1,6) else 0 end;
 return new;
end $$;
create or replace function private.eli_investigate_confirmed_incident() returns trigger language plpgsql set search_path='' as $$
declare rate boolean:=new.name='Blogger' and new.http_status=429;
begin
 if new.healthy is true then
  perform private.eli_v28_observe(new.name,false,format('HTTP %s en la sonda',new.http_status),'Mantener supervisión');
 elsif new.healthy is false and (rate or new.consecutive_failures>=2) then
  perform private.eli_v28_observe(new.name,true,
    format('HTTP %s · %s mediciones fallidas consecutivas. %s',coalesce(new.http_status::text,'sin respuesta'),new.consecutive_failures,
       case when rate then 'Blogger limitó la consulta del monitor. No demuestra una caída pública.' else 'Fallo en la sonda, causa interna sin verificar.' end),
    case when rate then 'Esperar la siguiente ventana. No repetir solicitudes inmediatas.' else 'Comparar acceso, última respuesta y estado de la conexión antes de intervenir.' end,
    not coalesce(rate,false),case when rate then 'Media' else 'Alta' end,
    case when rate then 'Pausa progresiva de la sonda, sin reintento inmediato' else 'Consulta de antecedentes y comprobación HTTP' end);
 end if;
 return new;
end $$;
do $change$
declare f text := pg_get_functiondef('private.eli_control_collect()'::regprocedure);
begin
 if strpos(f,$before$  requested bigint;$before$)=0 then raise exception 'Unexpected baseline: eli_control_collect'; end if;
 f:=replace(f,$before$  requested bigint;$before$,$after$  requested bigint;
  local_now timestamp:=now() at time zone 'America/Havana';
  snap jsonb; day_stats jsonb;$after$);
 if strpos(f,$before$  insert into private.eli_control_state$before$)=0 then raise exception 'Unexpected baseline: eli_control_collect'; end if;
 f:=replace(f,$before$  insert into private.eli_control_state$before$,$after$  begin
   snap:=private.eli_booking_evidence(local_now::date,local_now::date,local_now,true);
   if snap->'club_verified'='true'::jsonb then day_stats:=snap->'days'->(local_now::date::text); end if;
  exception when others then snap:=jsonb_build_object('club_verified',false,'sqlstate',sqlstate); end;
  insert into private.eli_control_state$after$);
 if strpos(f,$before$(select count(*) from public.estudio_reservas where fecha = (now() at time zone 'America/Havana')::date)$before$)=0 then raise exception 'Unexpected baseline: eli_control_collect'; end if;
 f:=replace(f,$before$(select count(*) from public.estudio_reservas where fecha = (now() at time zone 'America/Havana')::date)$before$,$after$day_stats->'reserved',
    'agenda_verified',day_stats is not null,'agenda_day',local_now::date,'agenda',day_stats,
    'academy_enrollments',(select count(*) from public.enrollments),
    'gift_cards',(select count(*) from eli_gift.cards),
    'gift_queue',(select count(*) from private.eli_gift_notice_outbox)$after$);
 if strpos(f,$before$    if probe.request_id is not null then$before$)=0 then raise exception 'Unexpected baseline: eli_control_collect'; end if;
 f:=replace(f,$before$    if probe.request_id is not null then$before$,$after$    if probe.name='Blogger' and probe.request_id is null and probe.http_status=429 and
       now()<probe.checked_at+make_interval(hours=>least(6,1<<least(3,greatest(0,probe.consecutive_failures-1)))) then continue; end if;
    if probe.request_id is not null then$after$);
 if strpos(f,$before$      where name=probe.name;$before$)=0 then raise exception 'Unexpected baseline: eli_control_collect'; end if;
 f:=replace(f,$before$      where name=probe.name;$before$,$after$      where name=probe.name;
      if probe.name='Blogger' and status=429 then
        update private.eli_control_probe set request_id=null where name=probe.name;
        continue;
      end if;$after$);
 if strpos(f,$before$  end loop;
end;$before$)=0 then raise exception 'Unexpected baseline: eli_control_collect'; end if;
 f:=replace(f,$before$  end loop;
end;$before$,$after$  end loop;
  perform private.eli_v28_scan(snap);
  if day_stats is not null then
   perform private.eli_send_private_notice(format('booking-soon:%s:%s:%s',a.id,a.fecha,a.hora),
     format('Cita próxima. %s · %s (hora de Cuba) · %s. Referencia %s.',a.fecha,to_char(a.hora,'HH24:MI'),a.servicio,left(a.id::text,8)))
    from jsonb_to_recordset(snap->'upcoming') a(id uuid,fecha date,hora time,servicio text)
    where not exists(select 1 from public.estudio_reservas l where l.id=a.id);
  end if;
end;$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('public.eli_control_read()'::regprocedure);
begin
 if strpos(f,$before$'administrator','Dairovis',$before$)=0 then raise exception 'Unexpected baseline: eli_control_read'; end if;
 f:=replace(f,$before$'administrator','Dairovis',$before$,$after$'administrator','Dairovis',
    'supervision',jsonb_build_object(
      'tasks',(select jsonb_build_object('active',count(*) filter(where status in ('queued','working')),
       'approval',count(*) filter(where status='approval'),'completed',count(*) filter(where status='completed' and report_id is not null),
       'failed',count(*) filter(where status='failed'))
       from private.eli_v27_tasks where actor=auth.uid()),
      'queue',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (
        select id,status,cursor,cardinality(plan) as stages,updated_at,last_error from private.eli_v27_tasks
        where actor=auth.uid() order by (status in ('working','approval','queued')) desc,updated_at desc limit 12)t),
      'active',(select count(*) from private.eli_admin_memory where owner_id=auth.uid() and incident_service like 'V28/%' and archived_at is null and completed_at is null),
      'resolved',(select count(*) from private.eli_admin_memory where owner_id=auth.uid() and incident_service like 'V28/%' and completed_at is not null and archived_at is null),
      'approval',(select count(*) from private.eli_admin_memory where owner_id=auth.uid() and incident_service like 'V28/%' and completed_at is null and archived_at is null and diagnostic_evidence->>'approval'='true'),
      'history',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (
        select request_id,substr(incident_service,5) as service,created_at,completed_at,diagnostic_checked_at as checked,diagnostic_evidence as evidence
        from private.eli_admin_memory where owner_id=auth.uid() and incident_service like 'V28/%' and archived_at is null
        order by (completed_at is null) desc,diagnostic_checked_at desc limit 30)t),
      'quota',(select jsonb_build_object('observed',observed_at,'requests',remaining_requests,'tokens',remaining_tokens)
          from private.eli_groq_quota where owner_id=auth.uid() order by observed_at desc limit 1)
    ),$after$);
 if strpos(f,$before$where failures > 0$before$)=0 then raise exception 'Unexpected baseline: eli_control_read'; end if;
 f:=replace(f,$before$where failures > 0$before$,$after$where pending>delivered and failures > 0$after$);
 if strpos(f,$before$'whatseli-agenda-checkin')$before$)=0 then raise exception 'Unexpected baseline: eli_control_read'; end if;
 f:=replace(f,$before$'whatseli-agenda-checkin')$before$,$after$'whatseli-agenda-checkin','eli-v27-tasks','eli-gift-card-private-notices','eli-private-whatseli-notices','eli-diagnostic-tasks')$after$);
 if strpos(f,$before$select name, checked_at, healthy$before$)=0 then raise exception 'Unexpected baseline: eli_control_read'; end if;
 f:=replace(f,$before$select name, checked_at, healthy$before$,$after$select name, checked_at, case when name='Blogger' and http_status=429 then
         checked_at+make_interval(hours=>least(6,1<<least(3,greatest(0,consecutive_failures-1)))) end as next_probe, healthy$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('private.eli_check_private_notices()'::regprocedure);
begin
 if strpos(f,$before$    select 'academy-empty',count(*),
      'Academia. Hay %s cursos publicados sin módulos publicados.'
    from public.courses c where c.published and not exists (
      select 1 from public.academy_modules m where m.course_id=c.id and m.published)
    union all
$before$)=0 then raise exception 'Unexpected baseline: eli_check_private_notices'; end if;
 f:=replace(f,$before$    select 'academy-empty',count(*),
      'Academia. Hay %s cursos publicados sin módulos publicados.'
    from public.courses c where c.published and not exists (
      select 1 from public.academy_modules m where m.course_id=c.id and m.published)
    union all
$before$,$after$$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('public.eli_agenda_work(date,uuid)'::regprocedure);
begin
 if strpos(f,$before$declare req$before$)=0 then raise exception 'Unexpected baseline: eli_agenda_work'; end if;
 f:=replace(f,$before$declare req$before$,$after$declare snap jsonb; req$after$);
 if strpos(f,$before$  return jsonb_build_object('fecha',day,$before$)=0 then raise exception 'Unexpected baseline: eli_agenda_work'; end if;
 f:=replace(f,$before$  return jsonb_build_object('fecha',day,$before$,$after$  snap:=private.eli_booking_evidence(day,day,now() at time zone 'America/Havana',true);
  if snap->'club_verified' is distinct from 'true'::jsonb then raise exception 'Agenda del Club sin verificar'; end if;
  return jsonb_build_object('fecha',day,'resumen',snap->'days'->(day::text),$after$);
 if strpos(f,$before$(select count(*) from private.whatseli_staff_agenda(day))$before$)=0 then raise exception 'Unexpected baseline: eli_agenda_work'; end if;
 f:=replace(f,$before$(select count(*) from private.whatseli_staff_agenda(day))$before$,$after$snap->'days'->(day::text)->'reserved'$after$);
 if strpos(f,$before$(select count(*) from private.whatseli_staff_agenda(day) a where a.realizada)$before$)=0 then raise exception 'Unexpected baseline: eli_agenda_work'; end if;
 f:=replace(f,$before$(select count(*) from private.whatseli_staff_agenda(day) a where a.realizada)$before$,$after$snap->'days'->(day::text)->'completed'$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('private.eli_booking_report_line(text,jsonb)'::regprocedure);
begin
 if strpos(f,$before$Canceladas: sin registro verificable.$before$)=0 then raise exception 'Unexpected baseline: eli_booking_report_line'; end if;
 f:=replace(f,$before$Canceladas: sin registro verificable.$before$,$after$Cancelaciones registradas para esa fecha: %s.$after$);
 if strpos(f,$before$p_day->>'to_confirm',$before$)=0 then raise exception 'Unexpected baseline: eli_booking_report_line'; end if;
 f:=replace(f,$before$p_day->>'to_confirm',$before$,$after$p_day->>'to_confirm',coalesce(p_day->>'cancelled','sin verificar'),$after$);
 execute f;
end $change$;
do $change$
declare f text := pg_get_functiondef('private.eli_run_diagnostic_tasks()'::regprocedure);
begin
 if strpos(f,$before$ for task in select owner_id$before$)=0 then raise exception 'Unexpected baseline: eli_run_diagnostic_tasks'; end if;
 f:=replace(f,$before$ for task in select owner_id$before$,$after$ -- The existing five-minute runner independently checks the last monitor heartbeat.
 begin
  declare last_ok timestamptz; enabled boolean;
  begin
   select measured_at into last_ok from private.eli_control_state where singleton;
   select active into enabled from cron.job where jobname='eli-control-monitor';
   if not coalesce(enabled,false) or last_ok is null or last_ok<now()-interval '40 minutes'
      or exists(select 1 from private.eli_admin_memory where incident_service='V28/Monitor de ELI' and completed_at is null and archived_at is null) then
    perform private.eli_v28_observe('Monitor de ELI',
      not coalesce(enabled,false) or last_ok is null or last_ok<now()-interval '40 minutes',
      format('Monitor %s. Última medición · %s',case when enabled then 'activo' else 'inactivo o ausente' end,coalesce(last_ok::text,'sin medición')),
      'Comprobar el último error. Para restablecer la supervisión confirma la acción en el Centro de Control.');
   end if;
  end;
 exception when others then raise warning 'Monitor heartbeat not verified (%)',sqlstate;
 end;
 for task in select owner_id$after$);
 execute f;
end $change$;
