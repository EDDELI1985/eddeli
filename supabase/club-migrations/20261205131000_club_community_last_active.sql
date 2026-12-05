create table club_presence.activity (
  profile_id uuid primary key references public.club_community_profiles(id) on delete cascade,
  last_active_at timestamptz not null
);
alter table club_presence.activity enable row level security;
revoke all on club_presence.activity from public, anon, authenticated;

insert into club_presence.activity (profile_id, last_active_at)
select profile_id, max(seen_at) from club_presence.sessions group by profile_id;

create or replace function club_presence.set_status(p_page_id uuid, p_online boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
begin
  if viewer is null or p_page_id is null or p_online is null then
    return;
  end if;
  if p_online then
    delete from club_presence.sessions
      where profile_id = viewer and seen_at <= now() - interval '75 seconds';
    insert into club_presence.sessions (profile_id, page_id)
      select id, p_page_id from public.club_community_profiles where id = viewer
      on conflict (profile_id, page_id) do update set seen_at = greatest(club_presence.sessions.seen_at, now());
  else
    delete from club_presence.sessions where profile_id = viewer and page_id = p_page_id;
  end if;
  if found then
    insert into club_presence.activity (profile_id, last_active_at) values (viewer, now())
      on conflict (profile_id) do update set last_active_at = greatest(
        club_presence.activity.last_active_at, excluded.last_active_at
      );
  end if;
end;
$$;

create function club_presence.profile_activity(p_profile_ids uuid[])
returns table(profile_id uuid, is_online boolean, minutes_ago integer)
language sql stable security definer set search_path = '' as $$
  select a.profile_id,
         exists (select 1 from club_presence.sessions s
                 where s.profile_id = a.profile_id and s.seen_at > now() - interval '75 seconds'),
         greatest(0, floor(extract(epoch from (now() - a.last_active_at)) / 60))::integer
    from club_presence.activity a
    where a.profile_id = any(p_profile_ids[1:100])
      and exists (select 1 from public.club_community_profiles where id = (select auth.uid()));
$$;

create function public.club_community_profile_activity(p_profile_ids uuid[])
returns table(profile_id uuid, is_online boolean, minutes_ago integer)
language sql stable set search_path = '' as $$
  select * from club_presence.profile_activity(p_profile_ids);
$$;

revoke all on function club_presence.profile_activity(uuid[]),
  public.club_community_profile_activity(uuid[]) from public, anon, authenticated;
grant execute on function club_presence.profile_activity(uuid[]),
  public.club_community_profile_activity(uuid[]) to authenticated;
