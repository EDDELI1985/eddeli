-- EDDELI only. V28.1 a3b71a96. Install in one transaction after approval.
-- Private, invoker-only helpers. No new scheduler, HTTP calls or client RPCs.
create table private.eli_v29_days (
  owner_id uuid not null, day date not null, captured time not null,
  reserved integer not null check (reserved >= 0),
  primary key (owner_id,day)
);
create table private.eli_v29_decisions (
  owner_id uuid not null, day date not null, kind text not null,
  priority smallint not null check (priority between 1 and 3),
  evidence jsonb not null, review_on date, result jsonb,
  primary key (owner_id,day,kind)
);
alter table private.eli_v29_days enable row level security;
alter table private.eli_v29_decisions enable row level security;
revoke all on private.eli_v29_days,private.eli_v29_decisions from public,anon,authenticated;

-- A visit needs a dated receipt and an exact match of normalized name, Cuban
-- phone and service. Never group by titular (may be a staff account).
-- No names or phone numbers leave this query. A receipt is evidence of service,
-- not consent or proof of a medical/cosmetic need.
create function private.eli_v29_refills(d date) returns table (
  ref uuid, last_day date, typical int, due date
) language sql stable set search_path='' as $$
 with raw as (
   select r.id,r.fecha,lower(btrim(r.nombre)) as person,
          lower(btrim(r.servicio)) as svc,regexp_replace(r.telefono,'[^0-9]','','g') as digits
   from public.estudio_reservas r where r.fecha>=d-180
 ), norm as (
   select *,right(digits,8) as phone from raw
   where digits ~ '^(53)?[0-9]{8}$' and right(digits,8) !~ '^([0-9])\1{7}$'
 ), visits as (
   select n.*,lag(fecha) over(partition by phone,person,svc order by fecha,id) as prev
   from norm n where fecha<d and length(person)>=3
    and svc ~ '(retoque|relleno|mantenimiento|acrílic|acrilic|extensiones de pesta)' and svc !~ '(retiro|retirada|remoción|remocion)'
    and exists(select from public.whatseli_service_receipts s
      where s.reservation_id=n.id and s.recorded_at is not null
        and (s.recorded_at at time zone 'America/Havana')::date between n.fecha and d)
 ), rhythm as (
   select phone,person,svc,(array_agg(id order by fecha desc))[1] as ref,max(fecha) as last_day,
          round(avg(fecha-prev))::int as typical
   from visits group by phone,person,svc
   having count(distinct fecha)>=4 and min(fecha-prev)>=10 and max(fecha-prev)<=56
      and max(fecha-prev)-min(fecha-prev)<=7
 )
 select h.ref,h.last_day,h.typical,h.last_day+h.typical
 from rhythm h where h.last_day+h.typical between d and d+3
   and not exists(select from norm n where n.phone=h.phone
     and (n.person is distinct from h.person or n.fecha>h.last_day))
   and not exists(select from norm n where n.person=h.person and n.phone<>h.phone)
   and not exists(select from private.whatseli_club_requests b
       where right(regexp_replace(b.phone,'[^0-9]','','g'),8)=h.phone
       and b.requested_date>=d and b.imported_at is null)
 order by 4,1
$$;
revoke all on function private.eli_v29_refills(date) from public,anon,authenticated;

-- Compare the most recent full Tue-Sun week to five prior weeks.
-- Never impute absent measurements. Evaluate issued estimates against a
-- persistence baseline. Pause forecasts after two poor results in the last three.
create function private.eli_v29_week(o uuid,d date) returns jsonb
language plpgsql set search_path='' as $$
declare
  weeks int[]; base numeric; change_pct int; direction int; consistent int;
  forecast int; last_value int; bad int; n int; detail jsonb; note text;
begin
  if extract(isodow from d)<>7 then return null; end if;
  select array_agg(total order by w) into weeks from (
    select (d-day)/7 w,sum(reserved)::int total from private.eli_v29_days
     where owner_id=o and day between d-41 and d and extract(isodow from day)<>1
       and captured>=time '20:00' and captured<time '21:00'
     group by 1 having count(*)=6
  ) t;
  if cardinality(weeks) is distinct from 6 then return null; end if;
  last_value:=weeks[1];
  select avg(v) into base from unnest(weeks[2:6]) v;
  if base<5 or (select count(*) from unnest(weeks[2:6]) v where v>0)<4 then return null; end if;
  change_pct:=round(100*(last_value-base)/base);
  direction:=sign(last_value-base);
  select count(*) into consistent from generate_series(1,5) i
    where sign(weeks[i]-weeks[i+1])=direction;
  if abs(change_pct)<20 or abs(last_value-base)<2 then return null; end if;
  select count(*),count(*) filter(where (result->>'error')::int >= (result->>'baseline_error')::int)
    into n,bad from (
      select result from private.eli_v29_decisions where owner_id=o and kind='week'
       and day between d-56 and d-1 and result ? 'error' order by day desc limit 3
    ) past;
  note:=format('Hecho · %s reservas esta semana al corte de las 20 h, frente a %s de media en las cinco anteriores (%s%%).',
      last_value,round(base,1),change_pct);
  if consistent>=4 and bad<2 then
    -- Damped trend: half of the mean weekly change. Round only once.
    forecast:=greatest(0,round(last_value+(last_value-weeks[6])/10.0)::int);
    note:=note||format(E'\nPredicción orientativa · %s reservas la próxima semana. %s de 5 cambios en la misma dirección.',forecast,consistent);
  elsif bad>=2 then
    note:=note||format(E'\nAutocrítica · En %s de %s evaluaciones recientes la proyección no mejoró repetir el último dato. Suspendí la estimación.',bad,n);
  end if;
  note:=note||case when direction<0 then E'\nPropuesta · Revisar qué días perdieron reservas antes de decidir una promoción.'
       else E'\nPropuesta · Revisar la capacidad de atención antes de abrir más turnos.' end;
  detail:=jsonb_build_object('weeks_newest_first',weeks,'baseline',last_value,'forecast',forecast,
    'change_pct',change_pct,'poor_results',bad,'text',note);
  return detail;
end $$;
revoke all on function private.eli_v29_week(uuid,date) from public,anon,authenticated;

-- Observational outcomes only. Do not attribute a booking to a recommendation.
create function private.eli_v29_review(o uuid,d date,items jsonb,complete boolean)
returns void language plpgsql set search_path='' as $$
declare
  prev record; actual int; used boolean;
begin
  for prev in select * from private.eli_v29_decisions where owner_id=o
    and review_on<=d and result is null and day>=d-90
  loop
    actual:=null;
    if prev.kind='week' then
      select sum(reserved)::int into actual from private.eli_v29_days
       where owner_id=o and day between prev.day+2 and prev.day+7
       having count(*)=6;
      if actual is not null then
        update private.eli_v29_decisions set result=jsonb_build_object('actual',actual,
          'error',abs(actual-(prev.evidence->>'forecast')::int),
          'baseline_error',abs(actual-(prev.evidence->>'baseline')::int))
        where owner_id=o and day=prev.day and kind=prev.kind;
        continue;
      end if;
    elsif prev.kind='slots' and d=prev.day and complete then
      select exists(select from jsonb_to_recordset(items) x(booking_time time,state text)
        where x.state in ('booked','done') and x.booking_time=(prev.evidence->>'slot')::time) into used;
      update private.eli_v29_decisions set result=jsonb_build_object('occupied_at_cutoff',used)
        where owner_id=o and day=d and kind='slots';
      continue;
    end if;
    if d>prev.review_on then
      update private.eli_v29_decisions set result='{"unknown":true}'::jsonb
        where owner_id=o and day=prev.day and kind=prev.kind;
    end if;
  end loop;
end $$;
revoke all on function private.eli_v29_review(uuid,date,jsonb,boolean) from public,anon,authenticated;

-- Called only with the existing one-day owner snapshot. The local timestamp
-- is supplied by the monitor, not by a client or a second agenda request.
create function private.eli_v29_scan(snap jsonb,local_now timestamp) returns void
language plpgsql set search_path='' as $$
declare
  o uuid:=private.eli_owner_id(); d date:=local_now::date; t time:=local_now::time;
  a jsonb:=snap->'days'->(d::text); items jsonb:=snap->'appointments';
  complete boolean; cutoff boolean:=t>=time '20:00' and t<time '21:00';
  opening time; imminent text; insight jsonb;
  slots text; follow text; refs uuid[]; digest text; parts text[]:='{}';
  misses int; seen int;
begin
  if o is null or local_now is null or extract(isodow from d)=1
    or snap->'club_verified' is distinct from 'true'::jsonb
    or jsonb_typeof(a) is distinct from 'object'
    or not (a ?& array['reserved','confirmed','completed','pending','to_confirm','conflicts'])
    or exists(select from unnest(array['reserved','confirmed','completed','pending','to_confirm','conflicts']) k
       where jsonb_typeof(a->k) is distinct from 'number' or (a->>k) !~ '^[0-9]{1,6}$')
    or (a->>'reserved')::int<>(a->>'confirmed')::int+(a->>'completed')::int
    or (a->>'pending')::int<>(a->>'confirmed')::int+(a->>'to_confirm')::int
    or not pg_try_advisory_xact_lock(60173829) then return; end if;
  complete:=coalesce(jsonb_typeof(items)='array'
    and (snap->>'appointment_total')::integer=jsonb_array_length(items)
    and (select count(*) filter(where state='booked')=(a->>'confirmed')::int
      and count(*) filter(where state='requested')=(a->>'to_confirm')::int
      and count(*) filter(where state='done')=(a->>'completed')::int
      and count(*) filter(where booking_day is distinct from d or state is null)=0
      from jsonb_to_recordset(items) x(booking_day date,state text)),false);

  if cutoff then
    -- A partial or conflicting day must never train the weekly model.
    if not complete or (a->>'conflicts')::int<>0 then return; end if;
    insert into private.eli_v29_days values(o,d,t,(a->>'reserved')::int)
     on conflict do nothing;
    if not found then return; end if;
    perform private.eli_v29_review(o,d,items,complete);
    insight:=private.eli_v29_week(o,d);
    if insight is not null then
      insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence,review_on)
      values(o,d,'week',2,insight,case when insight->>'forecast' is not null then d+7 end);
      parts:=array_append(parts,'Importante · '||(insight->>'text'));
    end if;
    delete from private.eli_v29_days where owner_id=o and day<d-120;
    delete from private.eli_v29_decisions where owner_id=o and day<d-180;
  elsif t>=time '08:00' and t<time '20:00' then
    if complete and (a->>'to_confirm')::int>0 then
      -- Deduplicate per time, not per day. Group new risks in priority order.
      with fresh as (
        insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence)
        select distinct o,d,'risk:'||to_char(booking_time,'HH24:MI'),1,
          jsonb_build_object('time',booking_time,'status','requested')
        from jsonb_to_recordset(items) x(booking_time time,state text)
        where state='requested' and d+booking_time>local_now
          and d+booking_time<=local_now+interval '90 minutes'
        on conflict do nothing returning kind
      )
      select string_agg(substr(kind,6),', ' order by kind) into imminent from fresh;
      if imminent is not null then
        parts:=array_append(parts,format(E'Urgente · Hecho · Hay solicitudes sin confirmar para las %s.\nHipótesis · Podrían quedar sin atender. Revísalas antes de asignar esos turnos.',imminent));
      end if;
    end if;

    -- One commercial review per day. Store the check even if no leads match.
    if t>=time '09:00' and t<time '17:00' and complete and (a->>'conflicts')::int=0 then
      insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence)
        values(o,d,'review',3,'{}') on conflict do nothing;
      if found then
        select string_agg(format('Cita %s del %s · cada %s días, posible retoque hacia el %s.',
              left(r.ref::text,8),to_char(r.last_day,'DD/MM'),r.typical,to_char(r.due,'DD/MM')),E'\n' order by r.due,r.ref),
              array_agg(r.ref) into follow,refs
          from (select f.* from private.eli_v29_refills(d) f
            where not exists(select from private.eli_v29_decisions past where past.owner_id=o
              and past.kind='refill' and past.day>=d-14 and (past.evidence->'refs') ? f.ref::text)
            order by f.due,f.ref limit 3) r;
        if follow is not null then
          insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence)
            values(o,d,'refill',2,jsonb_build_object('refs',refs));
          parts:=array_append(parts,E'Importante · Hipótesis según visitas con comprobante\n'||follow||
            E'\nRevisa el historial y la agenda futura del Club antes de decidir cualquier seguimiento.');
        end if;
      end if;
      if jsonb_typeof(a->'available')='array' and not exists(
         select from private.eli_v29_decisions where owner_id=o and day=d and kind='slots') then
        select min(slot),string_agg(to_char(slot,'HH24:MI'),', ' order by slot) into opening,slots
        from (select distinct v::time as slot from jsonb_array_elements_text(a->'available') s(v)
          where v ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and d+v::time>=local_now+interval '60 minutes'
           and not exists(select from jsonb_to_recordset(items) z(booking_time time,state text)
             where z.booking_time=v::time and z.state in ('booked','done','requested'))
          order by 1 limit 3) picks;
        if opening is not null then
          select count(*),count(*) filter(where result->>'occupied_at_cutoff'='false')
             into seen,misses from (select result from private.eli_v29_decisions where owner_id=o
               and day>=d-14 and kind='slots' and result ? 'occupied_at_cutoff'
               order by day desc limit 3) prev;
          insert into private.eli_v29_decisions(owner_id,day,kind,priority,evidence,review_on)
            values(o,d,'slots',3,jsonb_build_object('slot',opening,'seen',seen,'misses',misses),d);
          parts:=array_append(parts,format('Secundario · Hecho · Horarios libres hoy a las %s según la agenda de las %s. ',
              slots,to_char(t,'HH24:MI'))||
            case when misses=3 then 'Autocrítica · Los tres primeros huecos sugeridos no figuraban ocupados al cierre. Revisa la demanda por hora antes de repetir la oferta.'
              else 'Propuesta · Verifica la disponibilidad antes de anunciar un turno de última hora.' end);
        end if;
      end if;
    end if;
  end if;
  if cardinality(parts)>0 then
    digest:=format(E'ELI V29 · %s · Hora de Cuba\n%s',to_char(d,'DD/MM/YYYY'),array_to_string(parts,E'\n\n'));
    -- Use existing owner-only deduplication. No recipient is supplied by a caller.
    if private.eli_send_private_notice('v29:'||d::text||':'||
        case when cutoff then 'week' when imminent is not null then 'risk:'||imminent when follow is not null then 'refill' else 'slots' end,
        digest) is not true then
      raise exception 'V29 notice not recorded';
    end if;
  end if;
end $$;
revoke all on function private.eli_v29_scan(jsonb,timestamp) from public,anon,authenticated;

-- Keep the V28.1 error handling and alert path. A failure in V29 rolls back
-- only its own work. Do not copy or replace the booking bridge.
do $attach$
declare
  src text:=pg_get_functiondef('private.eli_control_collect()'::regprocedure);
  anchor constant text:='  perform private.eli_v28_scan(snap);';
begin
  if cardinality(string_to_array(src,anchor))<>2 or strpos(src,'v28_error_stage')=0
     or strpos(src,'private.eli_v29_scan(')>0 then
    raise exception 'Expected the V28.1 diagnostic monitor';
  end if;
  execute replace(src,anchor,anchor||$hook$
  begin
    perform private.eli_v29_scan(snap,local_now);
  exception when others then
    raise warning 'ELI V29 analysis skipped (%)',sqlstate;
  end;$hook$);
end $attach$;
