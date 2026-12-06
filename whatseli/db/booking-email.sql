create table private.whatseli_booking_email (
 reservation_id uuid primary key references public.estudio_reservas(id) on delete cascade,
 email text not null check(length(email)<=254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
 enabled boolean not null default true,
 authorized_by uuid not null references auth.users(id),
 authorized_at timestamptz not null default now()
);
create table private.whatseli_email_dispatch (
 reservation_id uuid not null references public.estudio_reservas(id) on delete cascade,
 kind text not null check(kind in ('confirmation','24h','2h')),
 claimed_at timestamptz not null default now(),
 status text not null default 'claimed' check(status in ('claimed','sent','review')),
 gmail_id text,
 finished_at timestamptz,
 primary key(reservation_id,kind)
);
alter table private.whatseli_booking_email enable row level security;
alter table private.whatseli_email_dispatch enable row level security;
revoke all on private.whatseli_booking_email,private.whatseli_email_dispatch from public,anon,authenticated;
create function private.whatseli_set_booking_email(p_reservation uuid,p_email text,p_enabled boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.whatseli_can_manage_agenda() then raise exception 'Acceso no autorizado' using errcode='42501';end if;
 if not exists(select 1 from public.estudio_reservas r where r.id=p_reservation) then raise exception 'Reserva no disponible' using errcode='22023';end if;
 if p_enabled is null then raise exception 'Confirma la autorización de correo' using errcode='22023';end if;
 if not p_enabled then
  update private.whatseli_booking_email set enabled=false where reservation_id=p_reservation;return true;
 end if;
 if p_email is null or length(btrim(p_email))>254 or btrim(p_email)!~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Correo inválido' using errcode='22023';end if;
 insert into private.whatseli_booking_email(reservation_id,email,enabled,authorized_by) values(p_reservation,lower(btrim(p_email)),true,auth.uid())
 on conflict(reservation_id) do update set email=excluded.email,enabled=true,authorized_by=excluded.authorized_by,
 authorized_at=case when private.whatseli_booking_email.email=excluded.email and private.whatseli_booking_email.enabled then private.whatseli_booking_email.authorized_at else now() end;
 return true;
end$$;
create function private.whatseli_booking_email_state(p_reservation uuid)
returns table(email text,enabled boolean) language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.whatseli_can_manage_agenda() then raise exception 'Acceso no autorizado' using errcode='42501';end if;
 return query select e.email,e.enabled from private.whatseli_booking_email e where e.reservation_id=p_reservation;
end$$;
create function public.whatseli_set_booking_email(p_reservation uuid,p_email text,p_enabled boolean)
returns boolean language sql security invoker set search_path='' as $$select private.whatseli_set_booking_email(p_reservation,p_email,p_enabled)$$;
create function public.whatseli_booking_email_state(p_reservation uuid)
returns table(email text,enabled boolean) language sql security invoker set search_path='' as $$select * from private.whatseli_booking_email_state(p_reservation)$$;
create function public.whatseli_agenda_book_email(p_date date,p_time time,p_name text,p_phone text,p_service text,p_email text,p_enabled boolean)
returns uuid language plpgsql security invoker set search_path='' as $$
declare new_id uuid;
begin
 new_id:=private.whatseli_staff_book(p_date,p_time,p_name,p_phone,p_service);
 if p_enabled then perform private.whatseli_set_booking_email(new_id,p_email,true);end if;
 return new_id;
end$$;
revoke all on function private.whatseli_set_booking_email(uuid,text,boolean),private.whatseli_booking_email_state(uuid),public.whatseli_set_booking_email(uuid,text,boolean),public.whatseli_booking_email_state(uuid),public.whatseli_agenda_book_email(date,time,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function private.whatseli_set_booking_email(uuid,text,boolean),private.whatseli_booking_email_state(uuid),public.whatseli_set_booking_email(uuid,text,boolean),public.whatseli_booking_email_state(uuid),public.whatseli_agenda_book_email(date,time,text,text,text,text,boolean) to authenticated;
create function private.whatseli_claim_booking_email()
returns table(reservation_id uuid,kind text,email text,client_name text,service_name text,appointment_date date,appointment_time time,reference text)
language sql volatile security invoker set search_path='' as $$
 with eligible as (
  select r.id,e.email,r.nombre,r.servicio,r.fecha,r.hora,e.authorized_at,
   (r.fecha+r.hora) at time zone 'America/Havana' as starts
  from public.estudio_reservas r join private.whatseli_booking_email e on e.reservation_id=r.id
  where e.enabled and not exists(select 1 from public.whatseli_service_receipts c where c.reservation_id=r.id)
 ), candidate as (
  select e.*,k.kind
  from eligible e cross join lateral (values('confirmation'),('24h'),('2h')) k(kind)
  where e.starts>now()
   and ((k.kind='confirmation') or
   (k.kind='24h' and e.authorized_at<=e.starts-interval '24 hours' and e.starts-now()<=interval '24 hours' and e.starts-now()>interval '22 hours') or
   (k.kind='2h' and e.authorized_at<=e.starts-interval '2 hours' and e.starts-now()<=interval '2 hours' and e.starts-now()>interval '30 minutes'))
   and not exists(select 1 from private.whatseli_email_dispatch d where d.reservation_id=e.id and d.kind=k.kind)
   and (k.kind='confirmation' or exists(select 1 from private.whatseli_email_dispatch d where d.reservation_id=e.id and d.kind='confirmation' and d.status='sent'))
  order by case k.kind when 'confirmation' then 0 when '2h' then 1 else 2 end,e.starts,e.id limit 1
 ), claimed as (
  insert into private.whatseli_email_dispatch(reservation_id,kind) select c.id,c.kind from candidate c
  on conflict do nothing returning private.whatseli_email_dispatch.reservation_id,private.whatseli_email_dispatch.kind
 )
 select c.id,c.kind,c.email,c.nombre,c.servicio,c.fecha,c.hora,'EBS-'||c.id::text||'-'||c.kind
 from candidate c join claimed d on d.reservation_id=c.id and d.kind=c.kind
$$;
revoke all on function private.whatseli_claim_booking_email() from public,anon,authenticated;
create function private.whatseli_finish_booking_email(p_reservation uuid,p_kind text,p_status text,p_gmail_id text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_status not in ('sent','review') or (p_status='sent' and (p_gmail_id is null or length(p_gmail_id)>128)) then raise exception 'Estado inválido';end if;
 update private.whatseli_email_dispatch set status=p_status,gmail_id=case when p_status='sent' then p_gmail_id else null end,finished_at=now() where reservation_id=p_reservation and kind=p_kind and status='claimed';
 return found;
end$$;
revoke all on function private.whatseli_finish_booking_email(uuid,text,text,text) from public,anon,authenticated;