create schema if not exists private;
grant usage on schema private to authenticated, service_role;
create extension if not exists pg_cron;

create table public.profiles(id uuid primary key references auth.users, role text, approval_status text);
create table private.whatseli_staff_reminders(user_id uuid primary key references auth.users, enabled boolean not null default false, agenda_access_enabled boolean not null default false);
create table public.whatseli_contacts(user_id uuid primary key references auth.users, display_name text, phone text);
create table public.whatseli_profile_details(user_id uuid primary key references auth.users, photo text, share_presence boolean, discover_by_phone boolean);
create table public.whatseli_messages(id bigint generated always as identity primary key, user_id uuid references auth.users, request_id uuid, sender text, body text, created_at timestamptz not null default now(), unique(user_id,request_id,sender));
create table public.whatseli_threads(id uuid, a uuid, b uuid, a_name text, b_name text, a_block boolean, b_block boolean, created_at timestamptz);
create table public.whatseli_direct_messages(id bigint, thread_id uuid, sender_id uuid, body text, created_at timestamptz, delivered_at timestamptz, read_at timestamptz, revoked_at timestamptz);
create table public.courses(id uuid);
create table public.enrollments(id uuid);

-- The UI's presence and direct-chat support use empty, non-sensitive fixtures.
create function public.whatseli_heartbeat() returns boolean language sql as 'select true';
create function public.whatseli_peer_details() returns jsonb language sql as 'select ''[]''::jsonb';
create function public.whatseli_push_bound(p_endpoint text) returns boolean language sql as 'select false';
grant select on public.whatseli_contacts, public.whatseli_profile_details, public.whatseli_messages,
  public.whatseli_threads, public.whatseli_direct_messages to authenticated;
grant select on public.whatseli_contacts, public.whatseli_messages to service_role;
alter table public.whatseli_contacts enable row level security;
alter table public.whatseli_profile_details enable row level security;
alter table public.whatseli_messages enable row level security;
alter table public.whatseli_threads enable row level security;
alter table public.whatseli_direct_messages enable row level security;
create policy whatseli_own_contact_read on public.whatseli_contacts for select to authenticated using ((select auth.uid())=user_id);
create policy whatseli_details_own_read on public.whatseli_profile_details for select to authenticated using ((select auth.uid())=user_id);
create policy whatseli_own_messages_read on public.whatseli_messages for select to authenticated using ((select auth.uid())=user_id);
create table private.whatseli_hidden_messages (
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('dm','eli')),
 message_id bigint not null,
 hidden_at timestamptz not null default now(),
 primary key(user_id,kind,message_id)
);
alter table private.whatseli_hidden_messages enable row level security;
revoke all on private.whatseli_hidden_messages from public,anon,authenticated;
create function private.whatseli_message_visible(p_kind text,p_id bigint)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not exists(select 1 from private.whatseli_hidden_messages h where h.user_id=auth.uid() and h.kind=p_kind and h.message_id=p_id)
$$;
revoke all on function private.whatseli_message_visible(text,bigint) from public,anon,authenticated;
grant execute on function private.whatseli_message_visible(text,bigint) to authenticated;
create policy whatseli_eli_not_hidden on public.whatseli_messages as restrictive for select to authenticated using (private.whatseli_message_visible('eli',id));

-- Production role logic. The owner email is replaced with a synthetic address.
CREATE OR REPLACE FUNCTION private.eddeli_is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'admin'
      AND approval_status = 'approved'
  );
$function$;

CREATE OR REPLACE FUNCTION private.eli_control_is_owner()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.eddeli_is_admin() and exists (
    select 1 from auth.users u
    where u.id = auth.uid() and lower(u.email) = 'owner-v27@example.test'
      and u.email_confirmed_at is not null
  );
$function$;

CREATE OR REPLACE FUNCTION private.eli_owner_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select u.id from auth.users u join public.profiles p on p.id=u.id
 where lower(u.email)='owner-v27@example.test' and u.email_confirmed_at is not null and p.role='admin' and p.approval_status='approved'
$function$;

CREATE OR REPLACE FUNCTION private.whatseli_can_manage_agenda()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select auth.uid() is not null and (
    private.eddeli_is_admin() or exists (
      select 1
      from private.whatseli_staff_reminders s
      join auth.users u on u.id = s.user_id
      where s.user_id = auth.uid()
        and (s.enabled or s.agenda_access_enabled)
        and u.email_confirmed_at is not null
    )
  )
$function$;

CREATE OR REPLACE FUNCTION public.whatseli_admin_role()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select case when auth.uid() is null then 'client'
 when private.eddeli_is_admin() then 'admin'
 when private.whatseli_can_manage_agenda() then 'representative'
 else 'client' end
$function$;
