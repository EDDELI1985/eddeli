create table public.club_community_likes (
  post_id uuid not null references public.club_community_posts(id) on delete cascade,
  member_id uuid not null default auth.uid() references public.club_community_profiles(id) on delete cascade,
  primary key (post_id, member_id)
);
create index club_community_likes_member on public.club_community_likes(member_id);

create table public.club_community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.club_community_posts(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.club_community_profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index club_community_comments_post on public.club_community_comments(post_id, created_at desc, id desc);
create index club_community_comments_author on public.club_community_comments(author_id);

alter table public.club_community_likes enable row level security;
alter table public.club_community_comments enable row level security;
revoke all on public.club_community_likes, public.club_community_comments from public, anon, authenticated;
grant select on public.club_community_likes, public.club_community_comments to anon, authenticated;
grant insert (post_id), delete on public.club_community_likes to authenticated;
grant insert (post_id, body), delete on public.club_community_comments to authenticated;

-- The caller's existing post RLS also applies when these checks query posts.
create policy community_likes_read on public.club_community_likes for select to anon, authenticated using (
  exists (select 1 from public.club_community_posts p where p.id = post_id and p.moderated_at is null)
);
create policy community_likes_create on public.club_community_likes for insert to authenticated with check (
  member_id = (select auth.uid()) and exists (
    select 1 from public.club_community_posts p where p.id = post_id and p.moderated_at is null
  )
);
create policy community_likes_remove on public.club_community_likes for delete to authenticated
  using (member_id = (select auth.uid()));

create policy community_comments_read on public.club_community_comments for select to anon, authenticated using (
  exists (select 1 from public.club_community_posts p where p.id = post_id and p.moderated_at is null)
);
create policy community_comments_create on public.club_community_comments for insert to authenticated with check (
  author_id = (select auth.uid()) and exists (
    select 1 from public.club_community_posts p where p.id = post_id and p.moderated_at is null
  )
);
create policy community_comments_remove on public.club_community_comments for delete to authenticated
  using (author_id = (select auth.uid()));

create function public.club_community_post_counts(p_posts uuid[])
returns table(post_id uuid, likes bigint, comments bigint, liked boolean)
language sql stable security invoker set search_path = '' as $$
  select p.id,
    (select count(*) from public.club_community_likes l where l.post_id = p.id),
    (select count(*) from public.club_community_comments c where c.post_id = p.id),
    exists (select 1 from public.club_community_likes l where l.post_id = p.id and l.member_id = (select auth.uid()))
  from public.club_community_posts p
  where p.id = any(p_posts) and p.moderated_at is null
$$;
revoke all on function public.club_community_post_counts(uuid[]) from public, anon, authenticated;
grant execute on function public.club_community_post_counts(uuid[]) to anon, authenticated;
