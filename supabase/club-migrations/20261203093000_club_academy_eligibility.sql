begin;
create function public.club_academy_eligibility(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'profile_complete',nullif(trim(m.given_name),'') is not null
      and nullif(trim(m.family_name),'') is not null
      and nullif(trim(m.phone),'') is not null
      and nullif(trim(m.email),'') is not null
      and m.password_hash is not null
      and exists(select from club.member_profiles p where p.member_id=m.id and p.photo is not null),
    'has_booking',exists(select from club.public_booking_requests b where b.member_id=m.id)
      or exists(select from club.appointment_requests b where b.member_id=m.id)
  )
  from club.members m where m.id=club.member_from_token(p_token)
$$;
revoke all on function public.club_academy_eligibility(text) from public,anon,authenticated;
grant execute on function public.club_academy_eligibility(text) to anon,authenticated;
commit;
