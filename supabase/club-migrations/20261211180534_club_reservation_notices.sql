
create table club.eli_booking_notice_outbox (
  booking_id uuid primary key references club.public_booking_requests(id) on delete cascade,
  receipt_phone text not null,
  request_id bigint,
  requested_at timestamptz,
  next_attempt timestamptz not null default now()
);
alter table club.eli_booking_notice_outbox enable row level security;
revoke all on table club.eli_booking_notice_outbox from public,anon,authenticated;

create function club.eli_send_booking_notice(p_id uuid)
returns void language plpgsql set search_path='' as $$
declare
  booking club.public_booking_requests%rowtype;
  queued club.eli_booking_notice_outbox%rowtype;
  ack record;
  gateway text;
  secret text;
  delivery bigint;
  body text;
  category text;
begin
  select * into queued from club.eli_booking_notice_outbox where booking_id=p_id for update;
  if not found then return; end if;
  if queued.request_id is not null then
    select status_code,content into ack from net._http_response where id=queued.request_id;
    if found then
      if ack.status_code=200 and ack.content ~ '^\s*\{"ok":true\}\s*$' then
        delete from club.eli_booking_notice_outbox where booking_id=p_id;
        return;
      end if;
    elsif queued.requested_at>now()-interval '45 seconds' then
      return;
    end if;
  end if;
  select * into strict booking from club.public_booking_requests where id=p_id;
  select decrypted_secret into strict gateway from vault.decrypted_secrets where name='eli_reservation_notice_gateway';
  select decrypted_secret into strict secret from vault.decrypted_secrets where name='eli_reservation_notice_signing';
  category := case split_part(booking.service,'|',1)
    when 'unas' then '💅 Uñas' when 'pestanas' then '👁️ Pestañas'
    when 'cejas' then '✨ Cejas' when 'depilacion' then '🌸 Depilación'
    when 'decoraciones' then '🎨 Decoraciones' when 'cabello' then '💇 Cabello'
    when 'podologia' then '🦶 Podología' when 'facial' then '🧖 Facial'
    else split_part(booking.service,'|',1) end;
  body:=format(E'🔔 NUEVA RESERVA — ELI BEAUTY STUDIO\n\n🔖 Código de reserva: %s\n👤 Nombre y apellidos: %s\n📱 Teléfono: %s\n📅 Fecha de la cita: %s\n🕐 Hora: %s\n🏷️ Categoría: %s\n💅 Servicio: %s\n💰 Precio original: %s CUP\n💸 Descuento (5 %%): %s CUP\n💳 Total a cobrar: %s CUP',
    'EBS-'||upper(replace(booking.id::text,'-','')),
    regexp_replace(booking.name,'[[:cntrl:]]',' ','g'),queued.receipt_phone,
    to_char(booking.requested_date,'DD/MM/YYYY'),to_char(booking.requested_date+booking.requested_time,'HH12:MI AM'),
    category,split_part(booking.service,'|',2),
    translate(to_char(booking.price,'FM999,999,999,990.00'),',.','.,'),
    translate(to_char(booking.price::numeric*0.05,'FM999,999,999,990.00'),',.','.,'),
    translate(to_char(booking.price::numeric*0.95,'FM999,999,999,990.00'),',.','.,'));
  delivery:=net.http_post(
    url:='https://ywkqfmxtceyktovyzhbt.supabase.co/functions/v1/eli-club-reservation-notice',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||gateway,'apikey',gateway,
      'x-eli-notice-signature',encode(extensions.hmac(p_id::text||E'\n'||body,secret,'sha256'),'hex')),
    body:=jsonb_build_object('id',p_id,'body',body),timeout_milliseconds:=8000
  );
  update club.eli_booking_notice_outbox set request_id=delivery,requested_at=now(),next_attempt=now()+interval '30 seconds'
  where booking_id=p_id;
exception when others then
  update club.eli_booking_notice_outbox set next_attempt=now()+interval '1 minute' where booking_id=p_id;
  raise warning 'No se pudo entregar el aviso de Club ELI (SQLSTATE %)',sqlstate;
end;
$$;

create function club.eli_queue_booking_notice()
returns trigger language plpgsql security definer set search_path='' as $$
declare entered_phone text:=nullif(current_setting('eli.booking_receipt_phone',true),'');
begin
  if entered_phone is null or entered_phone !~ '^[0-9+()[:blank:]-]{6,20}$'
    or regexp_replace(entered_phone,'[^0-9]','','g')<>new.phone then
    entered_phone:=new.phone;
  end if;
  insert into club.eli_booking_notice_outbox(booking_id,receipt_phone)
    values(new.id,entered_phone) on conflict do nothing;
  perform club.eli_send_booking_notice(new.id);
  return new;
end;
$$;

create function club.eli_retry_booking_notices()
returns void language plpgsql set search_path='' as $$
declare booking uuid;
begin
  for booking in select booking_id from club.eli_booking_notice_outbox
    where next_attempt<=now() order by next_attempt,booking_id limit 25 for update skip locked
  loop perform club.eli_send_booking_notice(booking); end loop;
end;
$$;
revoke all on function club.eli_send_booking_notice(uuid),club.eli_queue_booking_notice(),club.eli_retry_booking_notices() from public,anon,authenticated;

create trigger eli_queue_booking_notice after insert on club.public_booking_requests
for each row execute function club.eli_queue_booking_notice();

select cron.schedule('eli-club-booking-notices','* * * * *','select club.eli_retry_booking_notices();');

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
   perform set_config('eli.booking_receipt_phone',left(btrim(p_phone),20),true);
   insert into club.public_booking_requests(id,name,phone,service,requested_date,requested_time,price,member_id) values(p_id,n,ph,p_service,p_date,p_time,amount,mid);
   perform set_config('eli.booking_receipt_phone','',true);
 end if;
 return jsonb_build_object('code','EBS-'||upper(replace(p_id::text,'-','')),'price',amount,'discount',amount*0.05,'total',amount*0.95,'registered',true);
end;
$function$;
