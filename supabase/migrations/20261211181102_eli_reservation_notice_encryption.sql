create or replace function public.eli_receive_club_reservation_notice(p_id uuid,p_body text,p_signature text)
returns boolean language plpgsql security definer set search_path='' as $$
declare secret text; notice text;
begin
  if p_id is null or p_body is null or length(p_body) not between 100 and 4096
    or p_body !~ '^[A-Za-z0-9+/=]+$'
    or p_signature is null or p_signature !~ '^[0-9a-f]{64}$' then
    raise invalid_parameter_value;
  end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name='eli_reservation_notice_signing';
  if secret is null or extensions.digest(p_signature,'sha256') <>
      extensions.digest(encode(extensions.hmac(p_id::text||E'\n'||p_body,secret,'sha256'),'hex'),'sha256') then
    raise insufficient_privilege;
  end if;
  notice := extensions.pgp_sym_decrypt(decode(p_body,'base64'),
    encode(extensions.hmac('reservation-notice-encryption-v1',secret,'sha256'),'hex'));
  if length(notice) not between 100 and 1500
    or notice not like E'🔔 NUEVA RESERVA — ELI BEAUTY STUDIO\n%' then
    raise invalid_parameter_value;
  end if;
  return private.eli_booking_notice_delivered('new-booking:'||p_id,notice);
end;
$$;
