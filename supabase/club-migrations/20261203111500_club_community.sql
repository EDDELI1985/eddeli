create table public.club_community_profiles (
  id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 50),
  bio text not null default '' check (char_length(bio) <= 220),
  avatar_path text check (avatar_path ~ ('^' || id::text || '/avatar-[0-9a-f-]{36}[.]jpg$')),
  created_at timestamptz not null default now()
);

create table public.club_community_follows (
  follower_id uuid not null default auth.uid() references public.club_community_profiles(id) on delete cascade,
  followed_id uuid not null references public.club_community_profiles(id) on delete cascade,
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);
create index club_community_follows_reverse on public.club_community_follows (followed_id, follower_id);

create table public.club_community_posts (
  id uuid primary key,
  author_id uuid not null default auth.uid() references public.club_community_profiles(id) on delete cascade,
  image_path text not null unique check (image_path = author_id::text || '/post-' || id::text || '.jpg'),
  caption text not null default '' check (char_length(caption) <= 400),
  description text not null default '' check (char_length(description) <= 160),
  visibility text not null default 'public' check (visibility in ('public', 'followers', 'private')),
  moderated_at timestamptz,
  created_at timestamptz not null default now()
);
create index club_community_posts_newest on public.club_community_posts (created_at desc, id desc);
create index club_community_posts_by_author on public.club_community_posts (author_id, created_at desc, id desc);

create table public.club_community_reports (
  post_id uuid not null references public.club_community_posts(id) on delete cascade,
  reporter_id uuid not null default auth.uid() references public.club_community_profiles(id) on delete cascade,
  reason text not null check (reason in ('Contenido inapropiado', 'Privacidad', 'Spam', 'Otro')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  primary key (post_id, reporter_id)
);
create index club_community_pending_reports on public.club_community_reports (created_at desc) where resolved_at is null;
create index club_community_reports_reporter on public.club_community_reports (reporter_id);

alter table public.club_community_profiles enable row level security;
alter table public.club_community_follows enable row level security;
alter table public.club_community_posts enable row level security;
alter table public.club_community_reports enable row level security;

revoke all on public.club_community_profiles, public.club_community_follows, public.club_community_posts,
  public.club_community_reports from public, anon, authenticated;

grant select on public.club_community_profiles, public.club_community_follows, public.club_community_posts to anon, authenticated;
grant insert (display_name, bio, avatar_path), update (display_name, bio, avatar_path)
  on public.club_community_profiles to authenticated;
grant insert (followed_id), delete on public.club_community_follows to authenticated;
grant insert (id, image_path, caption, description, visibility), update (caption, description, visibility, moderated_at), delete
  on public.club_community_posts to authenticated;
grant select, insert (post_id, reason), update (resolved_at) on public.club_community_reports to authenticated;

create policy community_profiles_read on public.club_community_profiles for select to anon, authenticated using (true);
create policy community_profiles_create on public.club_community_profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy community_profiles_edit on public.club_community_profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy community_follows_read on public.club_community_follows for select to anon, authenticated using (true);
create policy community_follows_create on public.club_community_follows for insert to authenticated
  with check (follower_id = (select auth.uid()));
create policy community_follows_remove on public.club_community_follows for delete to authenticated
  using (follower_id = (select auth.uid()));

create policy community_reports_read on public.club_community_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.club_is_staff()));
create policy community_posts_read on public.club_community_posts for select to anon, authenticated using (
  (moderated_at is null and (
    visibility = 'public' or (visibility = 'followers' and exists (
      select 1 from public.club_community_follows f where f.followed_id = author_id and f.follower_id = (select auth.uid())
    ))
  )) or author_id = (select auth.uid())
);
create policy community_posts_staff_read on public.club_community_posts for select to authenticated using (
  (select public.club_is_staff()) and exists (
    select 1 from public.club_community_reports r where r.post_id = id
  )
);
create policy community_posts_create on public.club_community_posts for insert to authenticated
  with check (author_id = (select auth.uid()) and moderated_at is null);
create policy community_posts_edit on public.club_community_posts for update to authenticated
  using (author_id = (select auth.uid()) or (
    (select public.club_is_staff()) and exists (select 1 from public.club_community_reports r where r.post_id = id)
  ))
  with check (author_id = (select auth.uid()) or (
    (select public.club_is_staff()) and exists (select 1 from public.club_community_reports r where r.post_id = id)
  ));
create policy community_posts_remove on public.club_community_posts for delete to authenticated
  using (author_id = (select auth.uid()));

-- Limit column changes for the two kinds of post editors that share the authenticated role.
create function club.guard_community_post() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.moderated_at is distinct from old.moderated_at and not public.club_is_staff() then
    raise exception 'Solo el equipo puede moderar publicaciones.' using errcode = '42501';
  end if;
  if old.author_id is distinct from auth.uid() and
     (new.caption, new.description, new.visibility) is distinct from (old.caption, old.description, old.visibility) then
    raise exception 'Solo la autora puede editar la publicación.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger community_post_edit_guard before update on public.club_community_posts
  for each row execute function club.guard_community_post();
revoke all on function club.guard_community_post() from public, anon, authenticated;

create policy community_reports_create on public.club_community_reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and exists (
    select 1 from public.club_community_posts p where p.id = post_id and p.author_id <> (select auth.uid())
      and p.moderated_at is null
  ));
create policy community_reports_review on public.club_community_reports for update to authenticated
  using ((select public.club_is_staff())) with check ((select public.club_is_staff()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('club-community', 'club-community', false, 600000, array['image/jpeg']);

create policy community_images_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'club-community' and owner_id = (select auth.uid())::text
  and name ~ ('^' || (select auth.uid())::text || '/(avatar|post)-[0-9a-f-]{36}[.]jpg$')
  and exists (select 1 from public.club_community_profiles p where p.id = (select auth.uid()))
);
create policy community_images_read on storage.objects for select to anon, authenticated using (
  bucket_id = 'club-community' and (
    owner_id = (select auth.uid())::text
    or exists (select 1 from public.club_community_profiles p where p.avatar_path = name)
    or exists (select 1 from public.club_community_posts p where p.image_path = name)
  )
);
create policy community_images_remove on storage.objects for delete to authenticated using (
  bucket_id = 'club-community' and owner_id = (select auth.uid())::text
);
