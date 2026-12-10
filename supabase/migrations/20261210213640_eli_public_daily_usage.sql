create table private.eli_public_daily_usage (
  day date primary key,
  requests integer not null check (requests between 1 and 90)
);

alter table private.eli_public_daily_usage enable row level security;
revoke all on private.eli_public_daily_usage from public, anon, authenticated;

create function public.eli_public_take_quota()
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into private.eli_public_daily_usage (day, requests)
  values ((now() at time zone 'UTC')::date, 1)
  on conflict (day) do update
  set requests = private.eli_public_daily_usage.requests + 1
  where private.eli_public_daily_usage.requests < 90;
  return found;
end;
$$;

grant usage on schema private to service_role;
grant select, insert, update on private.eli_public_daily_usage to service_role;
revoke all on function public.eli_public_take_quota() from public, anon, authenticated;
grant execute on function public.eli_public_take_quota() to service_role;
