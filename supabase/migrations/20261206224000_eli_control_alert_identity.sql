create or replace function private.eli_control_notify_incident() returns trigger
language plpgsql set search_path = '' as $$
declare
  owner_id uuid;
  request uuid;
begin
  if new.healthy is distinct from false then
    new.consecutive_failures := 0;
    return new;
  end if;
  new.consecutive_failures := least(old.consecutive_failures + 1, 2);
  if old.consecutive_failures <> 1 then return new; end if;
  select u.id into owner_id
  from auth.users u join public.profiles p on p.id=u.id
  where lower(u.email)='beautyelistudio@gmail.com' and u.email_confirmed_at is not null
    and p.role='admin' and p.approval_status='approved';
  if owner_id is null then return new; end if;
  request := gen_random_uuid();
  begin
    insert into public.whatseli_messages(user_id,request_id,sender,body)
    values (owner_id, request,'eli',
      format('Alerta del Centro de Control: %s lleva dos comprobaciones consecutivas con incidencia. Revisa el Centro de Control en la Agenda ELI.',new.name));
  exception when others then
    raise warning 'No se pudo registrar la alerta del Centro de Control (SQLSTATE %)',sqlstate;
    new.consecutive_failures := 1;
  end;
  return new;
end;
$$;