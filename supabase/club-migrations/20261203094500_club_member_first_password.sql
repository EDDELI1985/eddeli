begin;
create or replace function public.club_create_password(p_token text,p_password text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  mid bigint:=club.member_from_token(p_token);
  member_row club.members%rowtype;
begin
  select * into member_row from club.members where id=mid and membership_state='active' for update;
  if not found then raise exception 'Vuelve a abrir tu tarjeta.'; end if;
  if member_row.password_hash is not null then
    raise exception 'Ya tienes una contraseña. Solicita un restablecimiento al equipo del Club.';
  end if;
  perform club.validate_password(p_password);
  update club.members set password_hash=extensions.crypt(p_password,extensions.gen_salt('bf',10)) where id=mid;
  return true;
end $$;

create or replace function public.club_profile_details(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('member',m.id,'name',m.name,'joined',m.joined_at,'phone',m.phone,'email',m.email,
    'password_ready',m.joined_at,'has_password',m.password_hash is not null,
    'has_recovery_code',m.access_token_hash=sha256(convert_to(p_token,'UTF8')))
  from club.members m where m.id=club.member_from_token(p_token)
$$;
commit;
