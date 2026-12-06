create or replace function private.whatseli_staff_book(p_date date,p_time time without time zone,p_name text,p_phone text,p_service text)
returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid:=gen_random_uuid(); s public.estudio_servicios%rowtype;
begin
 if not private.whatseli_can_manage_agenda() then raise insufficient_privilege;end if;
 select * into s from public.estudio_servicios where id=p_service;
 if not found then raise exception 'Servicio no disponible';end if;
 insert into public.estudio_reservas(id,titular,servicio_id,nombre,telefono,fecha,hora,categoria,servicio,precio)
 values(new_id,auth.uid(),s.id,btrim(p_name),btrim(p_phone),p_date,p_time,s.categoria,s.servicio,s.precio);
 return new_id;
end $$;
alter table private.whatseli_club_requests add column eli_reservation_id uuid references public.estudio_reservas(id) on delete set null;
create function public.eli_agenda_work(p_day date default null,p_request uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare req private.whatseli_club_requests%rowtype; chosen text; matches bigint; new_id uuid; day date;
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 if p_request is null then
  day:=coalesce(p_day,(now() at time zone 'America/Havana')::date);
  return jsonb_build_object('fecha',day,
   'reservas',(select count(*) from private.whatseli_staff_agenda(day)),
   'realizadas',(select count(*) from private.whatseli_staff_agenda(day) a where a.realizada),
   'pendientes',(select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (
    select c.id,c.requested_time as hora,c.service as servicio,
      exists(select 1 from public.estudio_reservas r where r.fecha=day and r.hora=c.requested_time) as ocupado
    from private.whatseli_club_requests c where c.requested_date=day and c.eli_reservation_id is null
    order by c.requested_time,c.id limit 8) q));
 end if;
 select * into req from private.whatseli_club_requests where id=p_request for update;
 if not found then return '{"estado":"no_encontrada"}'; end if;
 if req.eli_reservation_id is not null then return jsonb_build_object('estado','ya_importada','reserva',req.eli_reservation_id); end if;
 if req.requested_date is null or req.requested_time is null or (req.requested_date+req.requested_time) at time zone 'America/Havana'<=now() then return '{"estado":"horario_pasado"}'; end if;
 select min(id),count(*) into chosen,matches from public.estudio_servicios
 where lower(btrim(servicio))=lower(btrim(req.service)) and precio=req.price;
 if matches<>1 then return '{"estado":"servicio_por_revisar"}';end if;
 perform pg_advisory_xact_lock(hashtextextended(req.requested_date::text||':'||req.phone,0));
 if exists(select 1 from public.estudio_reservas r where r.fecha=req.requested_date and regexp_replace(r.telefono,'[^0-9]','','g')=req.phone) then
  return '{"estado":"reserva_existente_por_revisar"}';
 end if;
 begin
  new_id:=private.whatseli_staff_book(req.requested_date,req.requested_time,req.name,req.phone,chosen);
 exception when unique_violation then
  if exists(select 1 from public.estudio_reservas where fecha=req.requested_date and hora=req.requested_time) then return '{"estado":"ocupado"}';end if;
  raise;
 end;
 if not exists(select 1 from public.estudio_reservas where id=new_id and fecha=req.requested_date and hora=req.requested_time) then raise exception 'Reserva no verificada';end if;
 update private.whatseli_club_requests set eli_reservation_id=new_id where id=p_request;
 insert into private.eli_control_audit(actor,action) values(auth.uid(),'ELI: solicitud del Club confirmada y reserva verificada '||new_id);
 return jsonb_build_object('estado','confirmada','reserva',new_id,'fecha',req.requested_date,'hora',req.requested_time);
end $$;
revoke all on function public.eli_agenda_work(date,uuid) from public,anon,authenticated;
grant execute on function public.eli_agenda_work(date,uuid) to authenticated;