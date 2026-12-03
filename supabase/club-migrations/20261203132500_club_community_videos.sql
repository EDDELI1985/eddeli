alter table public.club_community_posts
  add column video_path text unique check (
    video_path in (author_id::text || '/post-' || id::text || '.mp4', author_id::text || '/post-' || id::text || '.webm')
  ),
  add column media_type text generated always as (
    case when video_path is null then 'photo'::text else 'video'::text end
  ) stored;
grant insert (video_path) on public.club_community_posts to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('club-community-videos', 'club-community-videos', false, 20971520, array['video/mp4','video/webm']);

create policy community_videos_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'club-community-videos' and owner_id = (select auth.uid())::text
  and name ~ ('^' || (select auth.uid())::text || '/post-[0-9a-f-]{36}[.](mp4|webm)$')
  and exists (select 1 from public.club_community_profiles p where p.id = (select auth.uid()))
);
create policy community_videos_public_read on storage.objects for select to anon, authenticated using (
  bucket_id = 'club-community-videos' and exists (
    select 1 from public.club_community_posts p
    where p.video_path = name and p.visibility = 'public' and p.moderated_at is null
  )
);
create policy community_videos_member_read on storage.objects for select to authenticated using (
  bucket_id = 'club-community-videos' and (
    owner_id = (select auth.uid())::text
    or exists (
      select 1 from public.club_community_posts p
        join public.club_community_follows f on f.followed_id = p.author_id
      where p.video_path = name and p.visibility = 'followers' and p.moderated_at is null
        and f.follower_id = (select auth.uid())
    )
    or ((select public.club_is_staff()) and exists (
      select 1 from public.club_community_posts p
        join public.club_community_reports r on r.post_id = p.id
      where p.video_path = name
    ))
  )
);
create policy community_videos_remove on storage.objects for delete to authenticated using (
  bucket_id = 'club-community-videos' and owner_id = (select auth.uid())::text
);

alter policy community_images_read on storage.objects using (
  bucket_id = 'club-community' and (
    owner_id = (select auth.uid())::text
    or exists (select 1 from public.club_community_profiles p where p.avatar_path = name)
    or exists (select 1 from public.club_community_posts p where p.image_path = name and p.video_path is null)
  )
);
