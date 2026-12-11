-- Only opaque request keys and occupied dates/times are copied from Blogger.
create table club.blogger_booking_slots (
  request_key text primary key,
  booking_day date not null,
  booking_time time not null
);
alter table club.blogger_booking_slots enable row level security;
revoke all on club.blogger_booking_slots from public,anon,authenticated;

create function public.club_blogger_booking_bridge(
  p_secret text, p_action text, p_day date default null, p_time time default null,
  p_request text default null, p_slots jsonb default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous club.blogger_booking_slots%rowtype;
  imported integer;
begin
  if p_secret is null or p_secret !~ '^[a-f0-9]{64}$'
    or sha256(convert_to(p_secret,'UTF8')) is distinct from
      decode('63f31ead3bb10ea265b6fb5e534ad8ded0968f59ca17bd217a4425f88c6d4566','hex') then
    raise insufficient_privilege;
  end if;
  if p_action='seed' then
    if jsonb_typeof(p_slots) is distinct from 'array' then raise invalid_parameter_value; end if;
    with imported_slots as (
      insert into club.blogger_booking_slots(request_key,booking_day,booking_time)
      select 'legacy:'||s.day::text||'T'||s.hour::text,s.day,s.hour
      from jsonb_to_recordset(p_slots) as s(day date,hour time)
      where s.day+s.hour > now() at time zone 'America/Havana'
      order by s.day,s.hour
      on conflict (request_key) do nothing
      returning booking_day,booking_time
    ), updated as (
      insert into club.booking_slots(booking_day,booking_time,bookings)
      select booking_day,booking_time,1 from imported_slots order by 1,2
      on conflict (booking_day,booking_time) do update
        set bookings=club.booking_slots.bookings+1
      returning 1
    )
    select count(*) into imported from updated;
    return jsonb_build_object('ok',true,'importadas',imported);
  end if;
  if p_action is distinct from 'claim' or p_request is null or p_request !~ '^[a-f0-9]{64}$'
    or p_day is null or p_time is null then raise invalid_parameter_value; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request,70));
  select * into previous from club.blogger_booking_slots where request_key=p_request;
  if found then
    if (previous.booking_day,previous.booking_time) is distinct from (p_day,p_time) then
      raise invalid_parameter_value;
    end if;
  else
    if extract(isodow from p_day)=1 or p_time not between time '09:00' and time '17:00'
      or extract(minute from p_time)<>0 or extract(second from p_time)<>0
      or p_day+p_time<=now() at time zone 'America/Havana' then
      raise exception using errcode='22023',
        message='Selecciona un horario futuro de martes a domingo.';
    end if;
    insert into club.booking_slots(booking_day,booking_time,bookings)
      values(p_day,p_time,1) on conflict (booking_day,booking_time) do nothing;
    if not found then
      return jsonb_build_object('ok',false,'mensaje','Este horario ya está reservado.');
    end if;
    insert into club.blogger_booking_slots values(p_request,p_day,p_time);
  end if;
  return jsonb_build_object('ok',true,'codigo','EBS-'||upper(left(p_request,8)));
end
$$;
revoke all on function public.club_blogger_booking_bridge(text,text,date,time,text,jsonb) from public,anon,authenticated;
grant execute on function public.club_blogger_booking_bridge(text,text,date,time,text,jsonb) to anon;
