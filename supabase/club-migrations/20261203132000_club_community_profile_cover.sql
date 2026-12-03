alter table public.club_community_profiles
  add column cover_path text check (cover_path ~ ('^' || id::text || '/cover-[0-9a-f-]{36}[.]jpg$'));

grant update (cover_path) on public.club_community_profiles to authenticated;

alter policy community_images_upload on storage.objects with check (
  bucket_id = 'club-community' and owner_id = (select auth.uid())::text
  and name ~ ('^' || (select auth.uid())::text || '/(avatar|cover|post)-[0-9a-f-]{36}[.]jpg$')
  and exists (select 1 from public.club_community_profiles p where p.id = (select auth.uid()))
);

create policy community_cover_read on storage.objects for select to anon, authenticated using (
  bucket_id = 'club-community' and exists (
    select 1 from public.club_community_profiles p where p.cover_path = name
  )
);
