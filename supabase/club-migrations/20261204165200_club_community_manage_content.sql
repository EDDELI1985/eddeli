begin;

-- Keep the publication ID and upload replacements to a fresh object path.
alter table public.club_community_posts
  drop constraint club_community_posts_check,
  drop constraint club_community_posts_check1,
  add constraint club_community_posts_image_path_check check (
    image_path ~ ('^' || author_id::text || '/post-' || id::text || '(-v-[0-9a-f-]{36})?[.]jpg$')
  ),
  add constraint club_community_posts_video_path_check check (
    video_path ~ ('^' || author_id::text || '/post-' || id::text || '(-v-[0-9a-f-]{36})?[.](mp4|webm)$')
  );
grant update (image_path, video_path) on public.club_community_posts to authenticated;

create or replace function club.guard_community_post() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.moderated_at is distinct from old.moderated_at and not public.club_is_staff() then
    raise exception 'Solo el equipo puede moderar publicaciones.' using errcode = '42501';
  end if;
  if old.author_id is distinct from auth.uid() and
     (new.caption, new.description, new.visibility, new.image_path, new.video_path) is distinct from
     (old.caption, old.description, old.visibility, old.image_path, old.video_path) then
    raise exception 'Solo la autora puede editar la publicación.' using errcode = '42501';
  end if;
  if (new.video_path is null) is distinct from (old.video_path is null) then
    raise exception 'La publicación debe conservar su tipo de archivo.' using errcode = '23514';
  end if;
  return new;
end;
$$;

alter policy community_images_upload on storage.objects with check (
  bucket_id = 'club-community' and owner_id = (select auth.uid())::text
  and name ~ ('^' || (select auth.uid())::text || '/((avatar|cover)-[0-9a-f-]{36}|post-[0-9a-f-]{36}(-v-[0-9a-f-]{36})?)[.]jpg$')
  and exists (select 1 from public.club_community_profiles p where p.id = (select auth.uid()))
);
alter policy community_videos_upload on storage.objects with check (
  bucket_id = 'club-community-videos' and owner_id = (select auth.uid())::text
  and name ~ ('^' || (select auth.uid())::text || '/post-[0-9a-f-]{36}(-v-[0-9a-f-]{36})?[.](mp4|webm)$')
  and exists (select 1 from public.club_community_profiles p where p.id = (select auth.uid()))
);

-- Authors can manage their expired stories from their own profile.
alter policy community_stories_expire on public.club_community_posts
  using (not is_story or created_at > now() - interval '24 hours' or author_id = (select auth.uid()));

commit;
