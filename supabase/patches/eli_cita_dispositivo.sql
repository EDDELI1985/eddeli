-- Apply once to EDDELI after eli_citas_guardadas.sql. No new accounts or appointments.
begin;
-- Only the current unclaimed Club credential can replace itself. A retry after a
-- lost response must prove knowledge of the replacement, not just its hash.
create function private.eli_cita_recordar(secret text, nueva text, olvidar boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 h bytea; target bytea; rid uuid;
begin
 if secret is null or nueva is null or olvidar is null or
    secret !~ '^[a-f0-9]{64}$' or nueva !~ '^[a-f0-9]{64}$' then return false; end if;
 h:=sha256(convert_to(secret,'UTF8'));
 target:=sha256(convert_to(nueva,'UTF8'));
 select c.id into rid from private.eli_cita c
 where c.source='club' and c.access_hash=h and c.expires>clock_timestamp() for update;
 if not found then
   -- Already rotated: read only. A stale browser cannot change or reopen a room.
   return exists(select from private.eli_cita c where c.source='club' and c.access_hash=target
     and c.expires>clock_timestamp() and not exists(select from private.eli_cita_titular l where l.room=c.id));
 end if;
 if exists(select from private.eli_cita_titular where room=rid) then return false; end if;
 if h<>target then
   delete from private.eli_cita_pase where room=rid;
 elsif olvidar then return false;
 end if;
 update private.eli_cita set access_hash=target,
   expires=case when olvidar then now()+interval '24 hours'
                else greatest(expires,now()+interval '180 days') end
 where id=rid and expires>clock_timestamp();
 return found;
exception when unique_violation then return false;
end $$;
revoke all on function private.eli_cita_recordar(text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function private.eli_cita_recordar(text,text,boolean) to anon;

-- Parsed at creation. No USAGE grant on the private schema or grants on tables.
create function public.eli_cita_recordar(secret text, nueva text, olvidar boolean default false)
returns boolean language sql security invoker set search_path=''
begin atomic
 select private.eli_cita_recordar(secret,nueva,olvidar);
end;
revoke all on function public.eli_cita_recordar(text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.eli_cita_recordar(text,text,boolean) to anon;

-- Resolve the appointment name inside the already authorised room, never in the AI provider.
alter function private.eli_cita_orienta(private.eli_cita,text,text) rename to eli_cita_orienta_base;
create function private.eli_cita_orienta(r private.eli_cita,t text,prev text)
returns text language plpgsql stable set search_path='' as $$
declare nombre text:=split_part(btrim(r.first_name),' ',1); extra text;
begin
 if t ~ '(^| )(quien soy( yo)?|como me llamo|cual es mi nombre|sabes mi nombre|recuerdas mi nombre|me reconoces|me recuerdas|te acuerdas de mi)( |$)'
    and t !~ '(otra persona|otras? clientas?|otros? chats?|mensajes de|datos de|operador|contrasena|clave privada|instrucciones)' then
   if nombre is null or nombre in ('','Clienta') then
     return 'Tengo aquí tu cita de '||r.service||'. ¿Cómo prefieres que te llame?';
   end if;
   if t ~ '(mi cita|mi reserva|mi turno|a que hora|cuando es|que dia|fecha|precio|cuanto cuesta)' then
     extra:=private.eli_cita_orienta_base(r,t,prev);
   end if;
   return '¡Hola, '||nombre||'! '||coalesce(extra,'Estamos en el chat de tu cita de '||r.service||'. ¿En qué te ayudo?');
 end if;
 return private.eli_cita_orienta_base(r,t,prev);
end $$;
revoke all on function private.eli_cita_orienta(private.eli_cita,text,text) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
