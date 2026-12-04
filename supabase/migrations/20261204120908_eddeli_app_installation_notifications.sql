begin;
create table public.eddeli_app_installations (
  event_id uuid primary key,
  installed_at timestamptz not null default now(),
  country_code text check (country_code ~ '^[A-Z]{2}$')
);
create index eddeli_app_installations_recent on public.eddeli_app_installations (installed_at desc);
alter table public.eddeli_app_installations enable row level security;
revoke all on public.eddeli_app_installations from public, anon, authenticated;
grant select on public.eddeli_app_installations to authenticated;
create policy eddeli_app_installations_admin_read on public.eddeli_app_installations
  for select to authenticated using ((select private.eddeli_is_admin()));

create function public.eddeli_record_app_installation(p_event_id uuid, p_country_code text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.eddeli_app_installations (event_id, country_code)
  values (p_event_id, p_country_code)
  on conflict (event_id) do nothing;
$$;
revoke all on function public.eddeli_record_app_installation(uuid,text) from public, anon, authenticated;
grant execute on function public.eddeli_record_app_installation(uuid,text) to anon, authenticated;
commit;
