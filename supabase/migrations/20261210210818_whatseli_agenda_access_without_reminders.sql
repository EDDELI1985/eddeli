alter table private.whatseli_staff_reminders
  add column agenda_access_enabled boolean not null default false;

create or replace function private.whatseli_can_manage_agenda()
returns boolean
language sql stable security definer
set search_path = ''
as $$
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
$$;
