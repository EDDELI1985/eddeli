create or replace function club.eli_send_booking_notice(p_id uuid)
returns void language plpgsql set search_path='' as $$
declare
  booking club.public_booking_requests%rowtype;
  queued club.eli_booking_notice_outbox%rowtype;
  ack record;
  gateway text;
  secret text;
  delivery bigint;
  body text;
  encrypted_body text;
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
  encrypted_body:=replace(encode(extensions.pgp_sym_encrypt(body,
    encode(extensions.hmac('reservation-notice-encryption-v1',secret,'sha256'),'hex'),
    'cipher-algo=aes256,compress-algo=0'),'base64'),E'\n','');
  delivery:=net.http_post(
    url:='https://ywkqfmxtceyktovyzhbt.supabase.co/functions/v1/eli-club-reservation-notice',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||gateway,'apikey',gateway,
      'x-eli-notice-signature',encode(extensions.hmac(p_id::text||E'\n'||encrypted_body,secret,'sha256'),'hex')),
    body:=jsonb_build_object('id',p_id,'body',encrypted_body),timeout_milliseconds:=8000
  );
  update club.eli_booking_notice_outbox set request_id=delivery,requested_at=now(),next_attempt=now()+interval '30 seconds'
  where booking_id=p_id;
exception when others then
  update club.eli_booking_notice_outbox set next_attempt=now()+interval '1 minute' where booking_id=p_id;
  raise warning 'No se pudo entregar el aviso de Club ELI (SQLSTATE %)',sqlstate;
end;
$$;

