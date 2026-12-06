-- Staged migration. Do not apply until integration and rollback tests pass.
-- Club identities use a server-issued, immutable source UUID, never a real email match.
begin;
create table private.whatseli_club_access_rate (
 club_user_id uuid primary key,
 window_start timestamptz not null default now(),
 attempts integer not null check (attempts between 1 and 10)
);
alter table private.whatseli_club_access_rate enable row level security;
revoke all on private.whatseli_club_access_rate from public,anon,authenticated;
grant select,insert,update on private.whatseli_club_access_rate to service_role;
create function public.whatseli_club_reserve_access(p_club_user uuid)
returns boolean language sql volatile security invoker set search_path='' as $$
 with reservation as (
  insert into private.whatseli_club_access_rate as r(club_user_id,window_start,attempts)
   values(p_club_user,now(),1)
  on conflict(club_user_id) do update
   set window_start=case when r.window_start < now()-interval '10 minutes' then now() else r.window_start end,
       attempts=case when r.window_start < now()-interval '10 minutes' then 1 else r.attempts+1 end
   where r.window_start < now()-interval '10 minutes' or r.attempts<10
  returning 1
 )
 select exists(select 1 from reservation)
$$;
revoke all on function public.whatseli_club_reserve_access(uuid) from public,anon,authenticated;
grant execute on function public.whatseli_club_reserve_access(uuid) to service_role;

-- Only the isolated Club identities may start with no phone.
alter table public.whatseli_contacts alter column phone drop not null;
create policy whatseli_club_optional_phone_insert on public.whatseli_contacts
 as restrictive for insert to authenticated
 with check (phone is not null or
  (auth.jwt()->'app_metadata'->>'whatseli_club_source') = user_id::text);
create policy whatseli_club_optional_phone_update on public.whatseli_contacts
 as restrictive for update to authenticated
 using (true) with check (phone is not null or
  (auth.jwt()->'app_metadata'->>'whatseli_club_source') = user_id::text);
-- Do not allow discovery by phone until a real number is supplied.
-- Old phone regex constraint remains in force for non-null values.
commit;
