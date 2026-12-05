create schema club_presence;
revoke all on schema club_presence from public;
grant usage on schema club_presence to anon, authenticated;

create table club_presence.sessions (
  profile_id uuid not null references public.club_community_profiles(id) on delete cascade,
  page_id uuid not null,
  seen_at timestamptz not null default now(),
  primary key (profile_id, page_id)
);
alter table club_presence.sessions enable row level security;
revoke all on club_presence.sessions from public, anon, authenticated;

create function club_presence.set_status(p_page_id uuid, p_online boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
begin
  if viewer is null or p_page_id is null or p_online is null then
    return;
  end if;
  if not p_online then
    delete from club_presence.sessions where profile_id = viewer and page_id = p_page_id;
    return;
  end if;
  delete from club_presence.sessions
    where profile_id = viewer and seen_at <= now() - interval '75 seconds';
  insert into club_presence.sessions (profile_id, page_id)
    select id, p_page_id from public.club_community_profiles where id = viewer
    on conflict (profile_id, page_id) do update set seen_at = now();
end;
$$;

create function club_presence.online_profiles(p_profile_ids uuid[])
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct profile_id), '{}'::uuid[])
    from club_presence.sessions
    where profile_id = any(p_profile_ids[1:100])
      and seen_at > now() - interval '75 seconds';
$$;

create function public.club_community_set_presence(p_page_id uuid, p_online boolean)
returns void language sql set search_path = '' as $$
  select club_presence.set_status(p_page_id, p_online);
$$;

create function public.club_community_online_profiles(p_profile_ids uuid[])
returns uuid[] language sql stable set search_path = '' as $$
  select club_presence.online_profiles(p_profile_ids);
$$;

revoke all on function club_presence.set_status(uuid, boolean),
  public.club_community_set_presence(uuid, boolean) from public, anon, authenticated;
grant execute on function club_presence.set_status(uuid, boolean),
  public.club_community_set_presence(uuid, boolean) to authenticated;
revoke all on function club_presence.online_profiles(uuid[]),
  public.club_community_online_profiles(uuid[]) from public, anon, authenticated;
grant execute on function club_presence.online_profiles(uuid[]),
  public.club_community_online_profiles(uuid[]) to anon, authenticated;
