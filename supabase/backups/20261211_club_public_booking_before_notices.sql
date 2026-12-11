CREATE OR REPLACE FUNCTION public.club_public_booking(p_id uuid, p_name text, p_phone text, p_service text, p_date date, p_time time without time zone, p_token text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 n text := trim(coalesce(p_name,''));
 ph text := regexp_replace(coalesce(p_phone,''),'[^0-9]','','g');
 amount integer;
 mid bigint;
 prior club.public_booking_requests%rowtype;
begin
 if p_id is null or char_length(n)<2 or char_length(n)>160 or char_length(ph)<6 or char_length(ph)>20 or p_date is null or p_time is null or p_service is null then raise exception 'Revisa los datos de la reserva.'; end if;
 select v.price into amount from (values ('unas|Semipermanente uñas cortas',350),
('unas|Semipermanente uñas largas',500),
('unas|Semipermanente en pies',500),
('unas|Pedicura + Gelish',800),
('unas|Acrílicas #1 al #3',1500),
('unas|Acrílicas #4 al #6',1800),
('unas|Acrílicas #7 al #9',2000),
('unas|Acrílicas XXL',2500),
('unas|Acripie',1000),
('pestanas|Lifting',2800),
('pestanas|Retiro',600),
('pestanas|Efecto Clásico',2000),
('pestanas|Efecto Rímel',3000),
('pestanas|Efecto 2D',3600),
('pestanas|Efecto 3D',4000),
('pestanas|Efecto 4D',4600),
('pestanas|Efecto 5D',5000),
('pestanas|Wispy',4800),
('cejas|Laminado de Cejas',2000),
('cejas|Tinte Henna',1800),
('cejas|Laminado + Tinte',3800),
('cejas|Perfilación con Cera',600),
('cejas|Perfilación sin Cera',300),
('depilacion|Axila Femenina',500),
('depilacion|Axila Masculina',700),
('depilacion|Bozo y Barbilla',500),
('depilacion|Bozo y Barbilla Masculina',1000),
('decoraciones|Ojo de Gato',500),
('decoraciones|Cromado',500),
('decoraciones|Gel de Construcción',250),
('decoraciones|Relieve',250),
('decoraciones|Flores y Piedrería',300),
('cabello|Lavado, Secado y Planchado',800),
('cabello|Solo Planchado',200),
('cabello|Lavado',200),
('podologia|Servicio Completo',700),
('facial|Limpieza facial',1000)) as v(service,price) where v.service=p_service;
 if amount is null then raise exception 'Servicio no disponible.'; end if;
 if nullif(p_token,'') is not null then
   mid := club.member_from_token(p_token);
   if mid is null then raise exception 'Tu sesión ha caducado. Vuelve a entrar o reserva sin cuenta.'; end if;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(ph,0));
 select * into prior from club.public_booking_requests where id=p_id;
 if found then
   if prior.name<>n or prior.phone<>ph or prior.service<>p_service or prior.requested_date<>p_date or prior.requested_time<>p_time or prior.member_id is distinct from mid then raise exception 'No se pudo verificar esta solicitud.'; end if;
   amount := prior.price;
 else
   if (p_date+p_time) <= (now() at time zone 'America/Havana') or extract(isodow from p_date)=1 or p_time < time '09:00' or p_time > time '17:00' or extract(minute from p_time)<>0 or extract(second from p_time)<>0 then raise exception 'Selecciona un horario futuro de martes a domingo.'; end if;
   if (select count(*) from club.public_booking_requests where phone=ph and created_at>now()-interval '15 minutes')>=5 then raise exception 'Has enviado varias solicitudes. Consulta con el salón.'; end if;
   insert into club.public_booking_requests(id,name,phone,service,requested_date,requested_time,price,member_id) values(p_id,n,ph,p_service,p_date,p_time,amount,mid);
 end if;
 return jsonb_build_object('code','EBS-'||upper(replace(p_id::text,'-','')),'price',amount,'discount',amount*0.05,'total',amount*0.95,'registered',true);
end;
$function$;
