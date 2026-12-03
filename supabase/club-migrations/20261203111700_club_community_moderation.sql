-- A narrow staff-only lookup avoids recursive references between post and report policies.
create function club.community_has_report(p_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null and public.club_is_staff() then
    exists (select 1 from public.club_community_reports r where r.post_id = p_post)
  else false end
$$;
revoke all on function club.community_has_report(uuid) from public, anon, authenticated;
grant execute on function club.community_has_report(uuid) to authenticated;

alter policy community_posts_staff_read on public.club_community_posts
  using (club.community_has_report(id));

alter policy community_posts_edit on public.club_community_posts
  using (author_id = (select auth.uid()) or club.community_has_report(id))
  with check (author_id = (select auth.uid()) or club.community_has_report(id));
