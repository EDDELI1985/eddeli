-- WhatsEli: opt-in staff reminders. No existing messages or reservations changed.
create table private.whatseli_staff_reminders (
 user_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false,
 hours smallint[] not null default array[9,12,15,18]::smallint[],
 constraint whatseli_hours_valid check (cardinality(hours) between 1 and 12 and array_position(hours,null) is null and 0 <= all(hours) and 23 >= all(hours))
);
alter table private.whatseli_staff_reminders enable row level security;
revoke all on private.whatseli_staff_reminders from public, anon, authenticated;
create function private.whatseli_send_staff_reminders(p_now timestamptz default now())
returns integer language plpgsql security invoker set search_path = '' as $$
declare local_now timestamp := p_now at time zone 'America/Havana';
declare local_hour integer := extract(hour from local_now);
declare sent_count integer;
begin
 if extract(isodow from local_now)=1 or extract(minute from local_now)>=15 then return 0; end if;
 insert into public.whatseli_messages(user_id,request_id,sender,body)
 select s.user_id, md5('whatseli-staff-reminder-v1:'||s.user_id::text||':'||local_now::date::text||':'||local_hour::text)::uuid,
 'eli', case local_hour
 when 9 then '¡Buenos días! ¿Qué citas tenemos hoy? Recuerda registrar en la agenda de EDDELI cada reserva antes de confirmarla.'
 when 12 then '¿Qué servicios hemos realizado esta mañana? Revisa si ya están en la agenda de EDDELI y registra los que falten sin duplicarlos.'
 when 15 then '¿Hay citas nuevas o cambios para esta tarde? Comprueba los horarios disponibles en EDDELI antes de confirmar.'
 when 18 then 'Hora de revisar el cierre: ¿qué servicios se realizaron, qué cobros se recibieron y qué citas quedan pendientes? Mantén la agenda de EDDELI actualizada.'
 else '¿Cómo va la jornada? Recuerda actualizar la agenda de EDDELI y revisar las citas realizadas y pendientes.' end
 from private.whatseli_staff_reminders s
 join public.whatseli_contacts c on c.user_id=s.user_id
 where s.enabled and local_hour=any(s.hours)
 on conflict (user_id,request_id,sender) do nothing;
 get diagnostics sent_count = row_count;
 return sent_count;
end; $$;
revoke all on function private.whatseli_send_staff_reminders(timestamptz) from public, anon, authenticated;
-- Staff accounts must be explicitly authorized by the owner before enabling reminders.
-- No recipient is enrolled by this migration. Scheduling and delivery tests are separate.
