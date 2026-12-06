-- WhatsEli staff-only agenda integration; does not replace EDDELI reservations.
create function private.whatseli_can_manage_agenda()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (
 private.eddeli_is_admin() or exists (
 select 1 from private.whatseli_staff_reminders s
 join auth.users u on u.id=s.user_id
 where s.user_id=auth.uid() and s.enabled and u.email_confirmed_at is not null
 ))
$$;
revoke all on function private.whatseli_can_manage_agenda() from public,anon,authenticated;
grant execute on function private.whatseli_can_manage_agenda() to authenticated;
create table public.whatseli_service_receipts (
 reservation_id uuid primary key references public.estudio_reservas(id) on delete restrict,
 amount_cup numeric(12,2) not null check(amount_cup>=0 and amount_cup<=1000000),
 recorded_by uuid not null references auth.users(id),
 recorded_at timestamptz not null default now()
);
alter table public.whatseli_service_receipts enable row level security;
revoke all on public.whatseli_service_receipts from public,anon,authenticated;
create function private.whatseli_staff_agenda(p_date date)
returns table(id uuid,fecha date,hora time,nombre text,servicio text,total numeric,realizada boolean,cobrado numeric)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.whatseli_can_manage_agenda() then raise exception 'Acceso no autorizado' using errcode='42501';end if;
 if p_date is null then raise exception 'Fecha requerida';end if;
 return query select r.id,r.fecha,r.hora,r.nombre,r.servicio,coalesce(r.total,r.precio),c.reservation_id is not null,c.amount_cup
 from public.estudio_reservas r left join public.whatseli_service_receipts c on c.reservation_id=r.id
 where r.fecha=p_date order by r.hora;
end;$$;
create function private.whatseli_staff_book(p_date date,p_time time,p_name text,p_phone text,p_service text)
returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid:=gen_random_uuid(); s public.estudio_servicios%rowtype;
begin
 if not private.whatseli_can_manage_agenda() then raise exception 'Acceso no autorizado' using errcode='42501';end if;
 select * into s from public.estudio_servicios where id=p_service;
 if not found then raise exception 'Servicio no disponible';end if;
 insert into public.estudio_reservas(id,titular,servicio_id,nombre,telefono,fecha,hora,categoria,servicio,precio,descuento,total)
 values(new_id,auth.uid(),s.id,btrim(p_name),btrim(p_phone),p_date,p_time,s.categoria,s.servicio,s.precio,0,s.precio);
 return new_id;
end;$$;
create function private.whatseli_staff_complete(p_reservation uuid,p_amount numeric)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not private.whatseli_can_manage_agenda() then raise exception 'Acceso no autorizado' using errcode='42501';end if;
 if p_amount is null or p_amount<0 or p_amount>1000000 or p_amount<>round(p_amount,2) then raise exception 'Importe inválido';end if;
 if not exists(select 1 from public.estudio_reservas r where r.id=p_reservation and (r.fecha+r.hora) at time zone 'America/Havana'<=now()) then raise exception 'La cita no existe o todavía es futura';end if;
 insert into public.whatseli_service_receipts(reservation_id,amount_cup,recorded_by) values(p_reservation,p_amount,auth.uid()) on conflict(reservation_id) do nothing;
 return found;
end;$$;
revoke all on function private.whatseli_staff_agenda(date),private.whatseli_staff_book(date,time,text,text,text),private.whatseli_staff_complete(uuid,numeric) from public,anon,authenticated;
grant usage on schema private to authenticated;
grant execute on function private.whatseli_staff_agenda(date),private.whatseli_staff_book(date,time,text,text,text),private.whatseli_staff_complete(uuid,numeric) to authenticated;
create function public.whatseli_agenda_access() returns boolean language sql stable security invoker set search_path='' as $$select private.whatseli_can_manage_agenda()$$;
create function public.whatseli_agenda_day(p_date date) returns table(id uuid,fecha date,hora time,nombre text,servicio text,total numeric,realizada boolean,cobrado numeric) language sql stable security invoker set search_path='' as $$select * from private.whatseli_staff_agenda(p_date)$$;
create function public.whatseli_agenda_book(p_date date,p_time time,p_name text,p_phone text,p_service text) returns uuid language sql security invoker set search_path='' as $$select private.whatseli_staff_book(p_date,p_time,p_name,p_phone,p_service)$$;
create function public.whatseli_agenda_complete(p_reservation uuid,p_amount numeric) returns boolean language sql security invoker set search_path='' as $$select private.whatseli_staff_complete(p_reservation,p_amount)$$;
revoke all on function public.whatseli_agenda_access(),public.whatseli_agenda_day(date),public.whatseli_agenda_book(date,time,text,text,text),public.whatseli_agenda_complete(uuid,numeric) from public,anon,authenticated;
grant execute on function public.whatseli_agenda_access(),public.whatseli_agenda_day(date),public.whatseli_agenda_book(date,time,text,text,text),public.whatseli_agenda_complete(uuid,numeric) to authenticated;