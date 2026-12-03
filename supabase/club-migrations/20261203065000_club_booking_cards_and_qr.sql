begin;

create table club.booking_card_claims (
  booking_id uuid primary key references club.public_booking_requests(id),
  proof_hash bytea not null
);
create table club.booking_stamp_approvals (
  booking_id uuid primary key references club.public_booking_requests(id),
  approved_by uuid not null,
  approved_at timestamptz not null default now()
);
alter table club.booking_card_claims enable row level security;
alter table club.booking_stamp_approvals enable row level security;
revoke all on club.booking_card_claims, club.booking_stamp_approvals from public, anon, authenticated;

-- Keep the existing visit ledger and recognize the facial category used by the booking form.
alter table club.visits drop constraint visits_service_check,
  add constraint visits_service_check check (service in
    ('unas','pestanas','peluqueria','cejas','depilacion','decoraciones','podologia','facial'));

create function club.booking_phone(p_phone text) returns text
language sql immutable set search_path = '' as $$
  select case when length(digits)=8 then '53'||digits else digits end
  from (select regexp_replace(regexp_replace(coalesce(p_phone,''),'[^0-9]','','g'),'^00','') digits) v
$$;

create function public.club_public_booking_with_card(
  p_id uuid,p_name text,p_phone text,p_service text,p_date date,p_time time,p_proof text,p_token text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  booking club.public_booking_requests%rowtype;
  proof bytea;
  receipt jsonb;
begin
  if nullif(p_token,'') is not null then
    return public.club_public_booking(p_id,p_name,p_phone,p_service,p_date,p_time,p_token);
  end if;
  if p_id is null or p_proof is null or p_proof !~ '^[0-9a-f]{64}$' then
    raise exception 'Vuelve a abrir el formulario de citas.';
  end if;
  proof:=sha256(convert_to(p_proof,'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,2));
  select * into booking from club.public_booking_requests where id=p_id for update;
  if found then
    if not exists(select 1 from club.booking_card_claims where booking_id=p_id and proof_hash=proof)
      or booking.name is distinct from trim(p_name)
      or booking.phone is distinct from regexp_replace(p_phone,'[^0-9]','','g')
      or booking.service is distinct from p_service or booking.requested_date is distinct from p_date
      or booking.requested_time is distinct from p_time then
      raise exception 'No se pudo verificar esta solicitud.';
    end if;
    return jsonb_build_object('code','EBS-'||upper(replace(p_id::text,'-','')),
      'price',booking.price,'discount',booking.price*0.05,'total',booking.price*0.95,'registered',true);
  end if;
  receipt:=public.club_public_booking(p_id,p_name,p_phone,p_service,p_date,p_time,null);
  insert into club.booking_card_claims values(p_id,proof);
  return receipt;
end $$;

create function club.claimable_booking(p_id uuid,p_proof text) returns club.public_booking_requests
language plpgsql set search_path = '' as $$
declare booking club.public_booking_requests%rowtype;
begin
  if p_proof is null or p_proof !~ '^[0-9a-f]{64}$' then raise exception 'Abre tu solicitud de cita para continuar.'; end if;
  select b.* into booking from club.public_booking_requests b
  join club.booking_card_claims c on c.booking_id=b.id
  where b.id=p_id and c.proof_hash=sha256(convert_to(p_proof,'UTF8')) for update of b;
  if not found then raise exception 'Abre tu solicitud de cita para continuar.'; end if;
  return booking;
end $$;

create function public.club_activate_booking_card(
  p_id uuid,p_proof text,p_given text,p_family text,p_phone text,p_email text,p_password text,p_photo text,p_token text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  booking club.public_booking_requests:=club.claimable_booking(p_id,p_proof);
  phone_value text:=club.booking_phone(p_phone);
  email_value text:=lower(trim(p_email));
  fullname text:=trim(p_given)||' '||trim(p_family);
  mid bigint;
  access_hash bytea;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'Vuelve a abrir el formulario.'; end if;
  access_hash:=sha256(convert_to(p_token,'UTF8'));
  if booking.member_id is not null then
    if club.member_from_token(p_token)=booking.member_id then
      return club.card(booking.member_id);
    end if;
    raise exception 'Esta cita ya está vinculada. Entra con tu número de socia y contraseña.';
  end if;
  perform club.validate_identity(p_given,p_family,p_photo);
  perform club.validate_password(p_password);
  if email_value is null or length(email_value)>254 or email_value !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Revisa tu correo electrónico.';
  end if;
  if phone_value !~ '^[1-9][0-9]{6,14}$' or phone_value<>club.booking_phone(booking.phone) then
    raise exception 'Escribe el mismo teléfono que usaste al pedir la cita.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(email_value,3));
  perform pg_advisory_xact_lock(hashtextextended(lower(fullname),4));
  if exists(select from club.members m where lower(m.email)=email_value or
    (lower(m.name)=lower(fullname) and (nullif(m.phone,'') is null or club.booking_phone(m.phone)=phone_value))) then
    raise exception 'Ya existe una tarjeta con estos datos. Entra con tu cuenta o pide ayuda al salón para recuperarla.';
  end if;
  insert into club.invitations(id) values(p_id);
  insert into club.members(invitation_id,access_token_hash,name,given_name,family_name,phone,email,password_hash)
  values(p_id,sha256(extensions.gen_random_bytes(32)),fullname,trim(p_given),trim(p_family),'+'||phone_value,email_value,
    extensions.crypt(p_password,extensions.gen_salt('bf',10))) returning id into mid;
  insert into club.password_sessions(token_hash,member_id,expires_at) values(access_hash,mid,now()+interval '30 days');
  insert into club.member_profiles(member_id,photo) values(mid,p_photo);
  update club.public_booking_requests set member_id=mid where id=p_id;
  return club.card(mid);
end $$;

create function public.club_link_booking_card(p_id uuid,p_proof text,p_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  booking club.public_booking_requests:=club.claimable_booking(p_id,p_proof);
  mid bigint:=club.member_from_token(p_token);
begin
  if mid is null then raise exception 'Vuelve a entrar en tu tarjeta.'; end if;
  if booking.member_id=mid then return true; end if;
  if booking.member_id is not null then raise exception 'Esta cita ya está vinculada a otra tarjeta.'; end if;
  if not exists(select from club.members m where m.id=mid and
    (club.booking_phone(m.phone)=club.booking_phone(booking.phone) or
     (nullif(m.phone,'') is null and lower(m.name)=lower(booking.name)))) then
    raise exception 'El salón puede ayudarte a vincular esta cita con tu tarjeta.';
  end if;
  update club.public_booking_requests set member_id=mid where id=p_id;
  return true;
end $$;

create function public.club_approve_booking_stamp(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare booking club.public_booking_requests%rowtype;
begin
  if not public.club_is_staff() then raise exception 'Acceso restringido al equipo del salón.'; end if;
  select * into booking from club.public_booking_requests where id=p_id for update;
  if not found or booking.member_id is null then raise exception 'La reserva requiere una tarjeta vinculada.'; end if;
  if not exists(select from club.members where id=booking.member_id and membership_state='active') then
    raise exception 'La tarjeta de esta reserva no está activa.';
  end if;
  insert into club.booking_stamp_approvals(booking_id,approved_by) values(p_id,auth.uid())
  on conflict (booking_id) do nothing;
  return true;
end $$;

create function public.club_claim_booking_stamp(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  mid bigint:=club.member_from_token(p_token);
  booking club.public_booking_requests%rowtype;
  booking_reference text;
  added boolean:=false;
begin
  if mid is null then raise exception 'Entra en tu tarjeta para consultar tus sellos.'; end if;
  perform 1 from club.members where id=mid and membership_state='active' for update;
  if not found then raise exception 'Tu tarjeta no está activa.'; end if;
  select b.* into booking from club.public_booking_requests b
  join club.booking_stamp_approvals a on a.booking_id=b.id
  where b.member_id=mid and not exists(select 1 from club.visits v
    where v.reference='ebs-'||replace(b.id::text,'-',''))
  order by a.approved_at,b.id limit 1;
  if found then
    booking_reference:='ebs-'||replace(booking.id::text,'-','');
    insert into club.visits(member_id,reference,service,service_detail)
    values(mid,booking_reference,replace(split_part(booking.service,'|',1),'cabello','peluqueria'),split_part(booking.service,'|',2))
    on conflict (reference) do nothing;
    added:=found;
  end if;
  return jsonb_build_object('added',added,'card',club.card(mid));
end $$;

create function public.club_staff_bookings_with_stamp()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.club_is_staff() then raise exception 'Acceso restringido al equipo del salón.'; end if;
  return coalesce((select jsonb_agg(r.value||jsonb_build_object('stamp_approved',
    exists(select 1 from club.booking_stamp_approvals a where a.booking_id=(r.value->>'id')::uuid)) order by r.ordinality)
    from jsonb_array_elements(public.club_staff_public_bookings()) with ordinality r), '[]'::jsonb);
end $$;

revoke all on function club.booking_phone(text),club.claimable_booking(uuid,text),
  public.club_staff_bookings_with_stamp() from public,anon,authenticated;
grant execute on function public.club_staff_bookings_with_stamp() to authenticated;

revoke all on function
  public.club_public_booking_with_card(uuid,text,text,text,date,time,text,text),
  public.club_activate_booking_card(uuid,text,text,text,text,text,text,text,text),
  public.club_link_booking_card(uuid,text,text),public.club_claim_booking_stamp(text),
  public.club_approve_booking_stamp(uuid)
from public, anon, authenticated;
grant execute on function
  public.club_public_booking_with_card(uuid,text,text,text,date,time,text,text),
  public.club_activate_booking_card(uuid,text,text,text,text,text,text,text,text),
  public.club_link_booking_card(uuid,text,text),public.club_claim_booking_stamp(text)
to anon, authenticated;
grant execute on function public.club_approve_booking_stamp(uuid) to authenticated;
commit;
