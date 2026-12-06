CREATE OR REPLACE FUNCTION private.whatseli_run_agenda_checkin(p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c record; local_now timestamp := p_now at time zone 'America/Havana';
 slot_at timestamp := date_trunc('hour',local_now); hour_now integer := extract(hour from local_now);
 next_count integer; future_count integer; request_key uuid; sent_count integer:=0;
begin
 for c in select cfg.* from private.whatseli_agenda_checkin_config cfg
 join private.whatseli_staff_reminders staff using(user_id)
 join auth.users u on u.id=cfg.user_id
 join public.whatseli_contacts contact on contact.user_id=cfg.user_id
 where cfg.enabled and staff.enabled and u.email_confirmed_at is not null
 and exists(select 1 from public.whatseli_messages asked join public.whatseli_messages answered on answered.user_id=asked.user_id and answered.request_id=asked.request_id and answered.sender='eli' where asked.user_id=cfg.user_id and asked.sender='user' and answered.body ~* 'agenda del sal[oó]n del')
 for update of cfg skip locked
 loop
  update private.whatseli_agenda_checkin_log log set reply_message_id=(
    select min(reply.id) from public.whatseli_messages reply
    join public.whatseli_messages prompt on prompt.user_id=log.user_id and prompt.request_id=log.request_id and prompt.sender='eli'
    where reply.user_id=log.user_id and reply.sender='user' and reply.id>prompt.id
    and reply.body ~* '(^[[:space:]]*no[[:space:].!]*$|cita|turno|reprogram|cancel|reserv)'
  ) where log.user_id=c.user_id and log.reply_message_id is null;
  if extract(isodow from local_now)::integer <> all(c.workdays)
    or hour_now not between c.first_hour and c.last_hour
    or mod(hour_now-c.first_hour,c.cadence_hours)<>0 then continue; end if;
  if exists(select 1 from private.whatseli_agenda_checkin_log log
    where log.user_id=c.user_id and (log.slot=slot_at or log.reply_message_id is null)) then continue; end if;
  select count(*) filter(where fecha=local_now::date and hora>=local_now::time),
         count(*) filter(where fecha>local_now::date)
   into next_count,future_count from public.estudio_reservas
   where fecha between local_now::date and local_now::date+3;
  request_key:=gen_random_uuid();
  insert into private.whatseli_agenda_checkin_log(user_id,slot,request_id) values(c.user_id,slot_at,request_key);
  insert into public.whatseli_messages(user_id,request_id,sender,body) values
   (c.user_id,request_key,'eli',format('Revisé la agenda del salón. Hay %s registros para lo que queda de hoy y %s para los próximos tres días. ¿Tienes alguna cita por registrar, confirmar, modificar o cancelar para las próximas horas o días? Si no hay novedades, dime que no hay citas pendientes.',next_count,future_count));
  sent_count:=sent_count+1;
 end loop;
 return sent_count;
end;$function$

;
CREATE OR REPLACE FUNCTION public.whatseli_admin_agenda_checkin(p_enabled boolean DEFAULT NULL::boolean, p_first integer DEFAULT NULL::integer, p_last integer DEFAULT NULL::integer, p_cadence integer DEFAULT NULL::integer, p_workdays integer[] DEFAULT NULL::integer[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c private.whatseli_agenda_checkin_config%rowtype;
begin
 if auth.uid() is null or not private.eddeli_is_admin() then raise exception 'Acceso no autorizado' using errcode='42501';end if;
 select * into strict c from private.whatseli_agenda_checkin_config;
 if p_workdays is not null and (cardinality(p_workdays) not between 1 and 7 or exists(select 1 from unnest(p_workdays) d where d is null or d not between 1 and 7)) then
  raise exception 'Días inválidos';
 end if;
 if num_nonnulls(p_enabled,p_first,p_last,p_cadence,p_workdays)>0 then
  update private.whatseli_agenda_checkin_config set
   enabled=coalesce(p_enabled,enabled),first_hour=coalesce(p_first,first_hour),last_hour=coalesce(p_last,last_hour),
   cadence_hours=coalesce(p_cadence,cadence_hours),workdays=coalesce(p_workdays,workdays)
  where user_id=c.user_id returning * into c;
 end if;
 return (to_jsonb(c)-'user_id') || jsonb_build_object(
   'time_zone','America/Havana',
   'sent',(select count(*) from private.whatseli_agenda_checkin_log where user_id=c.user_id),
   'pending',(select count(*) from private.whatseli_agenda_checkin_log where user_id=c.user_id and reply_message_id is null),
   'last_slot',(select max(slot) from private.whatseli_agenda_checkin_log where user_id=c.user_id));
end;$function$

;
