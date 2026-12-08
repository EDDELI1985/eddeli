do $$
declare owner uuid:=private.eli_owner_id(); booking uuid:=gen_random_uuid(); ref text:=left(booking::text,8);
 future date:=(now() at time zone 'America/Havana')::date+14;
 club uuid:=gen_random_uuid(); course uuid:=gen_random_uuid();
 probe text:='PRUEBA CONTROLADA · Técnica '||left(gen_random_uuid()::text,8);
 f record;
begin
 if owner is null then raise exception 'Titular de pruebas no disponible'; end if;
 insert into public.estudio_reservas(id,titular,servicio_id,nombre,telefono,fecha,hora,categoria,servicio,precio,descuento,total)
 select booking,owner,s.id,'Prueba reversible 14','0000000000',future,time '09:00',s.categoria,s.servicio,s.precio,0,s.precio
 from public.estudio_servicios s limit 1;
 if not found then raise exception 'Sin servicio válido para control aislado'; end if;
 update public.estudio_reservas set hora=time '10:00' where id=booking;
 update public.estudio_reservas set hora=hora where id=booking;
 if (select count(*) from public.whatseli_messages where user_id=owner and sender='eli' and body like 'Nueva cita%Referencia '||ref||'.')<>1
 or (select count(*) from public.whatseli_messages where user_id=owner and sender='eli' and body like 'Cita modificada%Referencia '||ref||'.')<>1 then
  raise exception 'Falló detección de alta, cambio o identidad del evento';
 end if;
 insert into private.whatseli_club_requests(id,name,phone,service,requested_date,requested_time,price,created_at)
 values(club,'Prueba reversible 14','0000000000','Servicio de prueba',future-15,time '09:00',1,now());
 insert into public.courses(id,title,slug,published)
 values(course,'Prueba reversible 14','prueba-reversible-14-'||course,true);
 perform private.eli_check_private_notices();
 perform private.eli_check_private_notices();

 insert into private.eli_control_probe(name,url,healthy,checked_at,consecutive_failures)
 values(probe,'https://eddeli1985.github.io/eddeli/whatseli/',true,clock_timestamp(),0);
 update private.eli_control_probe set healthy=false,http_status=503,incident_since=now(),checked_at=clock_timestamp() where name=probe;
 if exists(select 1 from private.eli_admin_memory where owner_id=owner and incident_service=probe) then
  raise exception 'Una única medición no debe confirmar una incidencia';
 end if;
 update private.eli_control_probe set checked_at=clock_timestamp() where name=probe;
 update private.eli_control_probe set checked_at=clock_timestamp() where name=probe;
 if (select count(*) from private.eli_admin_memory where owner_id=owner and created_at=now() and incident_service in (probe,'Control privado: club-unimported','Control privado: academy-empty'))<>3 then
  raise exception 'Falló la detección o la deduplicación del monitor';
 end if;

 perform private.eli_run_diagnostic_tasks();
 perform private.eli_run_diagnostic_tasks();
 for f in select request_id,incident_service,diagnostic_state,diagnostic_evidence from private.eli_admin_memory
 where owner_id=owner and created_at=now() and incident_service in (probe,'Control privado: club-unimported','Control privado: academy-empty')
 loop
  if f.diagnostic_state is distinct from 'verified' or f.diagnostic_evidence is null then
   raise exception 'Falta resultado comprobado para %', f.incident_service;
  end if;
  if (select count(*) from public.whatseli_messages where user_id=owner and sender='eli'
    and request_id=md5('eli-diagnostic-result:'||owner||':'||f.request_id)::uuid
    and body like 'Investigación automática de ELI%')<>1 then
   raise exception 'Informe final ausente o duplicado para %',f.incident_service;
  end if;
  if not exists(select 1 from private.eli_operation_task where owner_id=owner and id=f.request_id and state='complete') then
   raise exception 'Falta el registro operativo para %',f.incident_service;
  end if;
 end loop;
 if exists(select 1 from public.whatseli_messages where body like 'Club de Fans. Hay%' or body like 'Academia. Hay %cursos publicados%') then
   raise exception 'El detector duplicó el informe con un aviso preliminar';
 end if;
 if exists(select 1 from public.whatseli_messages where user_id<>owner) then
  raise exception 'Destinatario inesperado';
 end if;
end $$;
select 'PASS alta y cambio de cita, confirmación técnica, Club, Academia, informe privado único y auditoría' as result;
