update private.whatseli_staff_reminders s set hours=array[9,11,13,15,17]::smallint[] from auth.users u where u.id=s.user_id and lower(u.email)='eliannealmenares9@gmail.com' and s.enabled;
create or replace function private.whatseli_send_staff_reminders(p_now timestamptz default now())
returns integer language plpgsql set search_path='' as $$
declare local_now timestamp := p_now at time zone 'America/Havana';
declare local_hour integer := extract(hour from local_now);
declare sent_count integer; total_count integer; done_count integer; due_count integer; income numeric; tomorrow_count integer; summary text; question text;
begin
 if extract(isodow from local_now)=1 or extract(minute from local_now)>=15 then return 0; end if;
 if not exists(select 1 from private.whatseli_staff_reminders s join auth.users u on u.id=s.user_id join public.whatseli_contacts c on c.user_id=s.user_id where s.enabled and local_hour=any(s.hours) and u.email_confirmed_at is not null) then return 0;end if;
 select count(*),count(c.reservation_id),count(*) filter(where c.reservation_id is null and r.hora<local_now::time),coalesce(sum(c.amount_cup),0) into total_count,done_count,due_count,income from public.estudio_reservas r left join public.whatseli_service_receipts c on c.reservation_id=r.id where r.fecha=local_now::date;
 select count(*) into tomorrow_count from public.estudio_reservas where fecha=local_now::date+1;
 summary:=format('En la agenda de hoy veo %s citas registradas, %s servicios con cobro registrado y %s CUP anotados.',total_count,done_count,income);
 question:=case local_hour when 9 then '¿Tenemos citas nuevas que todavía no aparecen? Cuéntame qué tienes previsto para hoy.' when 11 then '¿Ha entrado alguna reserva por teléfono o WhatsApp que falte registrar? Si no has podido hacerlo, dime qué te lo impide.' when 13 then '¿Qué servicios se han realizado esta mañana? ¿Están registrados los cobros?' when 15 then '¿Hay citas nuevas o cambios para la tarde? ¿Necesitas ayuda para anotarlos?' when 17 then format('Vamos a revisar el cierre. Mañana hay %s citas registradas. ¿Falta registrar algún servicio, cobro o nueva reserva?',tomorrow_count) else '¿Cómo va la jornada? ¿Necesitas ayuda con la agenda?' end;
 if due_count>0 then summary:=summary||format(' Hay %s citas con hora pasada sin constancia de cobro. ¿Se realizaron, se aplazaron o falta anotarlas?',due_count);end if;
 insert into public.whatseli_messages(user_id,request_id,sender,body)
 select s.user_id,md5('whatseli-staff-reminder-v1:'||s.user_id::text||':'||local_now::date::text||':'||local_hour::text)::uuid,'eli',
 case when lower(u.email)='eliannealmenares9@gmail.com' then 'Elianne, ' else 'Hola, ' end||summary||E'\n\n'||question||E'\n\nAgenda: https://eddeli1985.github.io/eddeli/whatseli/agenda.html'
 from private.whatseli_staff_reminders s join auth.users u on u.id=s.user_id join public.whatseli_contacts c on c.user_id=s.user_id
 where s.enabled and local_hour=any(s.hours) and u.email_confirmed_at is not null
 on conflict(user_id,request_id,sender) do nothing;
 get diagnostics sent_count=row_count; return sent_count;
end$$;
revoke all on function private.whatseli_send_staff_reminders(timestamptz) from public,anon,authenticated;