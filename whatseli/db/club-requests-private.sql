create table private.whatseli_club_requests (
 id uuid primary key,
 name text not null check(length(name) between 2 and 160),
 phone text not null check(phone ~ '^[0-9]{6,20}$'),
 service text not null check(length(service) between 1 and 200),
 requested_date date not null,
 requested_time time not null,
 price integer not null check(price>=0),
 created_at timestamptz not null,
 imported_at timestamptz not null default now()
);
alter table private.whatseli_club_requests enable row level security;
revoke all on private.whatseli_club_requests from public,anon,authenticated;
create function private.whatseli_club_requests_day(p_date date)
returns table(id uuid,name text,phone text,service text,requested_time time,price integer,created_at timestamptz,occupied boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.whatseli_can_manage_agenda() then raise exception 'Acceso no autorizado' using errcode='42501';end if;
 return query select c.id,c.name,c.phone,c.service,c.requested_time,c.price,c.created_at,
 exists(select 1 from public.estudio_reservas r where r.fecha=c.requested_date and r.hora=c.requested_time)
 or exists(select 1 from private.whatseli_club_requests x where x.id<>c.id and x.requested_date=c.requested_date and x.requested_time=c.requested_time)
 from private.whatseli_club_requests c where c.requested_date=p_date order by c.requested_time,c.created_at;
end$$;
create function public.whatseli_club_requests_day(p_date date)
returns table(id uuid,name text,phone text,service text,requested_time time,price integer,created_at timestamptz,occupied boolean)
language sql stable security invoker set search_path='' as $$select * from private.whatseli_club_requests_day(p_date)$$;
revoke all on function private.whatseli_club_requests_day(date),public.whatseli_club_requests_day(date) from public,anon,authenticated;
grant execute on function private.whatseli_club_requests_day(date),public.whatseli_club_requests_day(date) to authenticated;