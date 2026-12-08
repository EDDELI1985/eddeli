create function private.eli_v25_operational_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid; event_day date; event_id uuid; message text;
begin
 if tg_table_name='eli_groq_quota' then
  if new.http_status is distinct from 429 then return new; end if;
  target:=new.owner_id;
  event_day:=(new.observed_at at time zone 'America/Havana')::date;
  event_id:=md5('eli-groq-quota:'||target||':'||event_day)::uuid;
  message:='Aviso operativo de ELI. Groq devolvió HTTP 429. Revisa la cuota antes de repetir una consulta de razonamiento. Las herramientas de consulta directa siguen disponibles según sus permisos.';
 elsif tg_table_name='whatseli_agenda_checkin_log' then
  if new.expired_at is null or old.expired_at is not null or new.reply_message_id is not null then return new; end if;
  select u.id into target from auth.users u join public.profiles p on p.id=u.id
   where lower(u.email)='beautyelistudio@gmail.com' and u.email_confirmed_at is not null
     and p.role='admin' and p.approval_status='approved';
  if target is null then return new; end if;
  event_day:=new.slot::date;
  event_id:=md5('eli-checkin-expired:'||target||':'||new.user_id||':'||event_day)::uuid;
  message:='Aviso operativo de ELI. Una consulta programada a Elianne del '||event_day||' venció sin respuesta asociada. Revisa su conversación y el estado de las notificaciones antes de cambiar la programación.';
 end if;
 insert into public.whatseli_messages(user_id,request_id,sender,body) values(target,event_id,'eli',message)
 on conflict (user_id,request_id,sender) do nothing;
 return new;
exception when others then
 raise warning 'No se pudo registrar un aviso operativo de ELI';
 return new;
end $$;
revoke all on function private.eli_v25_operational_notice() from public,anon,authenticated,service_role;
create trigger eli_v25_groq_limit_notice after insert or update on private.eli_groq_quota
for each row execute function private.eli_v25_operational_notice();
create trigger eli_v25_checkin_expired_notice after update of expired_at on private.whatseli_agenda_checkin_log
for each row execute function private.eli_v25_operational_notice();
