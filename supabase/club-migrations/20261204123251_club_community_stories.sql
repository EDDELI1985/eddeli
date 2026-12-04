begin;
alter table public.club_community_posts
  add column is_story boolean not null default false;
grant insert (is_story) on public.club_community_posts to authenticated;

create policy community_stories_expire on public.club_community_posts
  as restrictive for select to anon, authenticated
  using (not is_story or created_at > now() - interval '24 hours');

create index club_community_active_stories_feed
  on public.club_community_posts (created_at desc, id desc)
  where is_story and moderated_at is null;
commit;
