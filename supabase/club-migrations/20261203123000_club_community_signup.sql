create table club.community_signup_limits (
  scope text not null,
  window_start timestamptz not null,
  attempts integer not null check (attempts > 0),
  primary key (scope, window_start)
);
alter table club.community_signup_limits enable row level security;
revoke all on club.community_signup_limits from public, anon, authenticated;

create function public.club_community_reserve_signup(p_client_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  minute_start timestamptz := date_trunc('minute', statement_timestamp());
  hour_start timestamptz := date_trunc('hour', statement_timestamp());
  counted integer;
begin
  delete from club.community_signup_limits
    where window_start < hour_start - interval '1 hour';
  if p_client_hash is not null then
    if p_client_hash !~ '^[0-9a-f]{64}$' then return false; end if;
    insert into club.community_signup_limits(scope, window_start, attempts)
      values ('ip:' || p_client_hash, hour_start, 1)
      on conflict (scope, window_start) do update
      set attempts = club.community_signup_limits.attempts + 1
      where club.community_signup_limits.attempts < 10
      returning attempts into counted;
    if not found then return false; end if;
  end if;
  insert into club.community_signup_limits(scope, window_start, attempts)
    values ('global', minute_start, 1)
    on conflict (scope, window_start) do update
    set attempts = club.community_signup_limits.attempts + 1
    where club.community_signup_limits.attempts < 30
    returning attempts into counted;
  return found;
end;
$$;
revoke all on function public.club_community_reserve_signup(text) from public, anon, authenticated;
grant execute on function public.club_community_reserve_signup(text) to service_role;
