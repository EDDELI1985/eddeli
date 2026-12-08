create schema private;
create function private.eli_control_is_owner() returns boolean language sql stable set search_path='' as
 'select coalesce(auth.jwt()->''app_metadata''->>''v25_fixture_role'' = ''owner'', false)';
create function private.whatseli_can_manage_agenda() returns boolean language sql stable set search_path='' as 'select false';
create function public.whatseli_admin_role() returns text language sql stable security definer set search_path='' as
 'select case when private.eli_control_is_owner() then ''admin'' else ''client'' end';

create table private.whatseli_staff_activation (user_id uuid primary key references auth.users(id),claimed_at timestamptz);
create table private.whatseli_agenda_checkin_config (user_id uuid primary key references auth.users(id),enabled boolean not null default false);
create table public.whatseli_contacts (user_id uuid primary key references auth.users(id));
create table public.whatseli_messages (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id),
 request_id uuid not null, sender text not null, body text not null,
 created_at timestamptz not null default now(), unique(user_id,request_id,sender)
);
alter table public.whatseli_messages enable row level security;
alter table public.whatseli_contacts enable row level security;
grant select,insert,delete on public.whatseli_messages to service_role;
grant usage,select on sequence public.whatseli_messages_id_seq to service_role;
grant select on public.whatseli_contacts to service_role;
create function private.memory_test_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.whatseli_contacts(user_id) values(new.id) on conflict do nothing;
 if new.raw_app_meta_data->>'v25_fixture_role'='representative' then
  insert into private.whatseli_staff_activation(user_id,claimed_at) values(new.id,now()) on conflict do nothing;
  insert into private.whatseli_agenda_checkin_config(user_id) values(new.id) on conflict do nothing;
 end if;
 return new;
end $$;
create trigger eli_v25_test_auth_user after insert or update of raw_app_meta_data on auth.users for each row execute function private.memory_test_profile();
create table private.eli_admin_memory (
 owner_id uuid not null references auth.users(id),request_id uuid not null,note text not null,
 kind text not null default 'note',created_at timestamptz not null default now(),
 completed_at timestamptz,archived_at timestamptz,primary key(owner_id,request_id)
);
alter table private.eli_admin_memory enable row level security;
revoke all on private.eli_admin_memory from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.eli_memory_manage(p_action text, p_id uuid DEFAULT NULL::uuid, p_text text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare affected integer;
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 if p_action='task' then
  insert into private.eli_admin_memory(owner_id,request_id,note,kind) values(auth.uid(),p_id,btrim(p_text),'task') on conflict do nothing;
  return 'true';
 elsif p_action in ('edit','archive','complete') then
  update private.eli_admin_memory
  set note=case when p_action='edit' then btrim(p_text) else note end,
      archived_at=case when p_action='archive' then now() else archived_at end,
      completed_at=case when p_action='complete' then now() else completed_at end
  where owner_id=auth.uid() and request_id=p_id and archived_at is null and (p_action<>'complete' or (kind='task' and completed_at is null));
  get diagnostics affected=row_count;
  return to_jsonb(affected=1);
 elsif p_action in ('list','tasks','match') then
  return coalesce((select jsonb_agg(to_jsonb(row_data)) from (
   select request_id as id,note,kind,completed_at from private.eli_admin_memory m
   where m.owner_id=auth.uid() and archived_at is null
   and (p_action<>'tasks' or (kind='task' and completed_at is null))
   and (p_action<>'match' or (completed_at is null and to_tsvector('pg_catalog.spanish',note) @@ plainto_tsquery('pg_catalog.spanish',p_text)))
   order by created_at desc,request_id limit case when p_action='match' then 2 else 4 end
  ) row_data),'[]'::jsonb);
 end if;
 raise invalid_parameter_value;
end $function$;

CREATE OR REPLACE FUNCTION public.eli_memory_recent()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 return coalesce((select jsonb_agg(note order by created_at desc,request_id) from
 (select note,created_at,request_id from private.eli_admin_memory where owner_id=auth.uid() and archived_at is null order by created_at desc,request_id limit 3) m),'[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.eli_memory_save(p_request uuid, p_note text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_owner uuid := auth.uid();
declare v_note text := regexp_replace(btrim(p_note),'[[:space:]]+',' ','g');
begin
  if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
  if p_request is null or v_note is null or char_length(v_note) not between 1 and 700 then
    raise invalid_parameter_value;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_owner::text, 21));
  insert into private.eli_admin_memory(owner_id,request_id,note)
  select v_owner,p_request,v_note
  where not exists (
    select 1 from private.eli_admin_memory m where m.owner_id=v_owner and m.kind='note'
      and m.archived_at is null and lower(regexp_replace(btrim(m.note),'[[:space:]]+',' ','g'))=lower(v_note)
  ) on conflict do nothing;
  return true;
end $function$;

revoke all on function public.eli_memory_manage(text,uuid,text), public.eli_memory_recent(), public.eli_memory_save(uuid,text) from public,anon;
grant execute on function public.eli_memory_manage(text,uuid,text), public.eli_memory_recent(), public.eli_memory_save(uuid,text) to authenticated;
