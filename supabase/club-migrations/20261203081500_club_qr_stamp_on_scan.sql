begin;

create table club.qr_stamp_scans (
  booking_id uuid primary key references club.public_booking_requests(id),
  scanned_at timestamptz not null default now()
);
alter table club.qr_stamp_scans enable row level security;
revoke all on club.qr_stamp_scans from public, anon, authenticated;

create or replace function public.club_claim_booking_stamp(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  mid bigint:=club.member_from_token(p_token);
  salon_date date:=(now() at time zone 'America/Havana')::date;
  booking club.public_booking_requests%rowtype;
  booking_reference text;
  added boolean:=false;
begin
  if mid is null then raise exception 'Entra en tu tarjeta para consultar tus sellos.'; end if;
  perform 1 from club.members where id=mid and membership_state='active' for update;
  if not found then raise exception 'Tu tarjeta no está activa.'; end if;

  select b.* into booking from club.public_booking_requests b
  where b.member_id=mid
    and (b.requested_date=salon_date or exists(
      select 1 from club.booking_stamp_approvals a where a.booking_id=b.id
    ))
    and not exists(select 1 from club.visits v where v.reference='ebs-'||replace(b.id::text,'-',''))
  order by (b.requested_date=salon_date) desc,b.requested_date,b.requested_time,b.id limit 1;

  if found then
    booking_reference:='ebs-'||replace(booking.id::text,'-','');
    insert into club.visits(member_id,reference,service,service_detail)
    values(mid,booking_reference,replace(split_part(booking.service,'|',1),'cabello','peluqueria'),split_part(booking.service,'|',2))
    on conflict (reference) do nothing;
    added:=found;
    if added then insert into club.qr_stamp_scans(booking_id) values(booking.id); end if;
  end if;
  return jsonb_build_object('added',added,'card',club.card(mid));
end $$;

create or replace function public.club_staff_bookings_with_stamp()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.club_is_staff() then raise exception 'Acceso restringido al equipo del salón.'; end if;
  return coalesce((select jsonb_agg(r.value||jsonb_build_object(
    'paid',case when scan.booking_id is not null then a.booking_id is not null else (r.value->>'paid')::boolean end,
    'stamp_scanned',scan.booking_id is not null,'stamp_approved',a.booking_id is not null) order by r.ordinality)
    from jsonb_array_elements(public.club_staff_public_bookings()) with ordinality r
    left join club.qr_stamp_scans scan on scan.booking_id=(r.value->>'id')::uuid
    left join club.booking_stamp_approvals a on a.booking_id=(r.value->>'id')::uuid), '[]'::jsonb);
end $$;

commit;
