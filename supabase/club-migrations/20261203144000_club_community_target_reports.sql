create table public.club_community_target_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.club_community_profiles(id) on delete cascade,
  profile_id uuid references public.club_community_profiles(id) on delete cascade,
  comment_id uuid references public.club_community_comments(id) on delete cascade,
  reason text not null check (reason in ('Acoso o amenazas','Privacidad','Suplantación o estafa','Contenido inapropiado','Spam','Otro')),
  snapshot text not null check (char_length(snapshot) <= 500),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  decision text check (decision in ('closed','hidden','restored')),
  check (num_nonnulls(profile_id, comment_id) = 1),
  unique (reporter_id, profile_id),
  unique (reporter_id, comment_id)
);
create index club_community_profile_reports_profile on public.club_community_target_reports(profile_id);
create index club_community_comment_reports_comment on public.club_community_target_reports(comment_id);
create index club_community_target_reports_pending on public.club_community_target_reports(created_at desc) where resolved_at is null;

create table public.club_community_hidden_targets (
  target_kind text not null check (target_kind in ('profile','comment')),
  target_id uuid not null,
  primary key (target_kind,target_id)
);

alter table public.club_community_target_reports enable row level security;
alter table public.club_community_hidden_targets enable row level security;
revoke all on public.club_community_target_reports, public.club_community_hidden_targets from public, anon, authenticated;
grant select, insert (profile_id,comment_id,reason), update (resolved_at,decision)
  on public.club_community_target_reports to authenticated;
grant select, insert, delete on public.club_community_hidden_targets to authenticated;

create policy community_target_report_create on public.club_community_target_reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));
create policy community_target_report_read on public.club_community_target_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.club_is_staff()));
create policy community_target_report_review on public.club_community_target_reports for update to authenticated
  using ((select public.club_is_staff())) with check ((select public.club_is_staff()));
create policy community_hidden_targets_staff on public.club_community_hidden_targets for all to authenticated
  using ((select public.club_is_staff())) with check ((select public.club_is_staff()));

-- Capture only content visible to the reporting user under the original RLS policies.
create function club.record_community_target_snapshot() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.profile_id is not null then
    select concat_ws(E'\n', p.display_name, nullif(p.bio,'')) into new.snapshot
      from public.club_community_profiles p where p.id=new.profile_id and p.id<>(select auth.uid());
  else
    select c.body into new.snapshot from public.club_community_comments c
      where c.id=new.comment_id and c.author_id<>(select auth.uid());
  end if;
  if new.snapshot is null then
    raise exception 'Este contenido no está disponible para reportar.' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function club.record_community_target_snapshot() from public, anon, authenticated;
create trigger community_target_report_snapshot before insert on public.club_community_target_reports
  for each row execute function club.record_community_target_snapshot();

create function club.community_target_visible(p_kind text,p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.club_community_hidden_targets h where h.target_kind=p_kind and h.target_id=p_id
  )
$$;
revoke all on function club.community_target_visible(text,uuid) from public, anon, authenticated;
grant execute on function club.community_target_visible(text,uuid) to anon, authenticated;

create policy community_profiles_moderation on public.club_community_profiles as restrictive for select to anon, authenticated
  using (id=(select auth.uid()) or club.community_target_visible('profile',id));
create policy community_posts_profile_moderation on public.club_community_posts as restrictive for select to anon, authenticated
  using (author_id=(select auth.uid()) or club.community_target_visible('profile',author_id));
create policy community_comments_moderation on public.club_community_comments as restrictive for select to anon, authenticated
  using (author_id=(select auth.uid()) or (
    club.community_target_visible('profile',author_id) and club.community_target_visible('comment',id)
  ));

create function public.club_community_review_target(p_report uuid,p_decision text) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  report public.club_community_target_reports;
  kind text;
  target uuid;
begin
  if auth.uid() is null or not public.club_is_staff() then
    raise exception 'Solo el equipo del Club puede moderar.' using errcode='42501';
  end if;
  if p_decision is null or p_decision not in ('closed','hidden','restored') then
    raise exception 'Decisión no válida.';
  end if;
  select * into strict report from public.club_community_target_reports where id=p_report for update;
  kind := case when report.profile_id is null then 'comment' else 'profile' end;
  target := coalesce(report.profile_id,report.comment_id);
  if p_decision='hidden' then
    insert into public.club_community_hidden_targets(target_kind,target_id) values (kind,target) on conflict do nothing;
  elsif p_decision='restored' then
    delete from public.club_community_hidden_targets where target_kind=kind and target_id=target;
  end if;
  update public.club_community_target_reports set resolved_at=now(), decision=p_decision where id=p_report;
end;
$$;
revoke all on function public.club_community_review_target(uuid,text) from public, anon, authenticated;
grant execute on function public.club_community_review_target(uuid,text) to authenticated;
