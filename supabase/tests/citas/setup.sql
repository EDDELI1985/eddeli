-- Disposable local Supabase only. No account from the live service is used.
create schema if not exists private;
create schema club;
create table private.test_owner(uid uuid primary key);
create function private.eli_owner_id() returns uuid language sql stable as $$
 select uid from private.test_owner limit 1
$$;
create function private.eli_control_is_owner() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid()=private.eli_owner_id()
$$;
create table public.estudio_reservas(id uuid primary key,titular uuid,nombre text,servicio text,fecha date,hora time,total numeric,creado_en timestamptz default now());
alter table public.estudio_reservas enable row level security;
create table club.public_booking_requests(id uuid primary key,name text,phone text,service text,requested_date date,
 requested_time time,price integer,member_id bigint,created_at timestamptz default now(),unique(requested_date,requested_time));
create table club.appointment_requests(id uuid primary key,member_id bigint,service text,preference text,verification_snapshot jsonb,created_at timestamptz default now());
create table club.booking_card_claims(booking_id uuid primary key,proof_hash bytea);
create function club.member_from_token(text) returns bigint language sql as $$select case when $1='fixture-member' then 76::bigint end$$;
-- Minimal catalog for isolated tests. Real guest ownership wrapper extracted from the project in CI.
create function public.club_public_booking(p_id uuid,p_name text,p_phone text,p_service text,p_date date,p_time time,p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_service<>'unas|Semipermanente uñas cortas' or p_date<=current_date then raise exception 'Servicio o fecha'; end if;
 insert into club.public_booking_requests(id,name,phone,service,requested_date,requested_time,price,member_id)
 values(p_id,p_name,p_phone,p_service,p_date,p_time,350,club.member_from_token(p_token));
 return jsonb_build_object('code','EBS-'||p_id,'price',350,'discount',17.5,'total',332.5,'registered',true);
end $$;
create function public.club_available_booking_times(p_date date) returns jsonb language sql as $$select '["09:00","10:00","11:00","12:00","13:00"]'::jsonb$$;

-- No completed social profile is required for a client to open their booking.
create table public.whatseli_contacts(user_id uuid primary key,display_name text,phone text);
alter table public.whatseli_contacts enable row level security;
grant select on public.whatseli_contacts to authenticated;
create policy own_test_contact on public.whatseli_contacts for select to authenticated using(user_id=auth.uid());
