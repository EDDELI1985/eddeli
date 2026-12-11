-- Existing duplicate requests remain intact. Each distinct slot is seeded
-- once so it stays occupied until its last reservation is removed.
lock table club.public_booking_requests in share row exclusive mode;

create table club.booking_slots (
  booking_day date not null,
  booking_time time not null,
  bookings integer not null check (bookings >= 0),
  primary key (booking_day,booking_time)
);
alter table club.booking_slots enable row level security;
revoke all on club.booking_slots from public,anon,authenticated;

insert into club.booking_slots(booking_day,booking_time,bookings)
select requested_date,requested_time,count(*)::integer
from club.public_booking_requests
group by requested_date,requested_time;

create function club.guard_booking_slot()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='UPDATE' and (new.requested_date,new.requested_time) is not distinct from
      (old.requested_date,old.requested_time) then
    return new;
  end if;
  if tg_op <> 'DELETE' then
    if extract(isodow from new.requested_date)=1
      or new.requested_time not between time '09:00' and time '17:00'
      or extract(minute from new.requested_time)<>0
      or extract(second from new.requested_time)<>0
      or new.requested_date+new.requested_time<=now() at time zone 'America/Havana' then
      raise exception using errcode='22023',
        message='Selecciona un horario futuro de martes a domingo.';
    end if;
    insert into club.booking_slots(booking_day,booking_time,bookings)
      values(new.requested_date,new.requested_time,1)
      on conflict (booking_day,booking_time) do nothing;
    if not found then
      raise exception using errcode='23505',message='Ese horario ya está ocupado.';
    end if;
  end if;
  if tg_op <> 'INSERT' then
    update club.booking_slots set bookings=bookings-1
      where booking_day=old.requested_date and booking_time=old.requested_time;
    delete from club.booking_slots
      where booking_day=old.requested_date and booking_time=old.requested_time and bookings=0;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end
$$;
revoke all on function club.guard_booking_slot() from public,anon,authenticated;

create trigger guard_booking_slot
before insert or update of requested_date,requested_time or delete on club.public_booking_requests
for each row execute function club.guard_booking_slot();

create function public.club_available_booking_times(p_date date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_char(p_date+available.hour,'HH24:MI')
    order by available.hour),'[]'::jsonb)
  from (select make_time(h,0,0) as hour from generate_series(9,17) h) available
  where extract(isodow from p_date)<>1
    and p_date+available.hour>now() at time zone 'America/Havana'
    and not exists(select 1 from club.booking_slots s
      where s.booking_day=p_date and s.booking_time=available.hour);
$$;
revoke all on function public.club_available_booking_times(date) from public,anon,authenticated;
grant execute on function public.club_available_booking_times(date) to anon,authenticated;
