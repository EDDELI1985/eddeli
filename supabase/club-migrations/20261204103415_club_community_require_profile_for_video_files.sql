alter policy community_videos_public_read on storage.objects
  to authenticated
  using (
    bucket_id = 'club-community-videos'
    and (
      exists (select 1 from public.club_community_profiles p where p.id = (select auth.uid()))
      or (select public.club_is_staff())
    )
    and exists (
      select 1 from public.club_community_posts p
      where p.video_path = name and p.visibility = 'public' and p.moderated_at is null
    )
  );
