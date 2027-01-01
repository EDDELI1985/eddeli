-- WhatsEli only. Apply atomically after eli_booking_chat.sql. Existing grants are preserved.
alter table private.eli_cita
 add column avatar bytea check (octet_length(avatar)=12288),
 add column avatar_rev integer not null default 0;
create or replace function private.eli_cita_start(doc jsonb, secret text) returns boolean
language plpgsql set search_path='' as $$
declare r private.eli_cita; h bytea;
begin
 if secret is null or secret !~ '^[0-9a-f]{64}$' then return false; end if;
 h:=sha256(convert_to(secret,'UTF8'));
 insert into private.eli_cita(source,booking,access_hash,first_name,service,slot,total)
 values(doc->>'source',(doc->>'booking')::uuid,h,coalesce(nullif(left(btrim(regexp_replace(doc->>'name','[[:space:][:cntrl:]]+',' ','g')),160),''),'Clienta'),left(doc->>'service',120),
 coalesce(nullif(left(doc->>'slot',120),''),'Por acordar'),(doc->>'total')::numeric)
 on conflict do nothing returning * into r;
 if not found then
   return exists(select 1 from private.eli_cita where access_hash=h and expires>now()
     and source=doc->>'source' and booking=(doc->>'booking')::uuid);
 end if;
 insert into private.eli_cita_msg(room,sender,body) values(r.id,'eli',
 '¡Hola, '||split_part(r.first_name,' ',1)||'! Soy ELI, la asistente virtual de Eli Beauty Studio. Recibí tu solicitud de '||r.service||
 ' para '||r.slot||'. '||case when r.source='estudio' then 'La reserva está guardada.' else 'Falta que el salón confirme el turno.' end||
 ' ¿En qué te puedo ayudar?');
 return true;
end $$;
create or replace function public.eli_cita_estudio(booking_id uuid,secret text) returns boolean
language plpgsql security definer set search_path='' as $$
declare doc jsonb;
begin
 select jsonb_build_object('source','estudio','booking',id,'name',trim(nombre),
 'service',servicio,'slot',to_char(fecha+hora,'DD/MM/YYYY HH24:MI'),'total',total)
 into doc from public.estudio_reservas where id=booking_id and titular=auth.uid() and creado_en>now()-interval '30 minutes';
 if not found then return false; end if;
 return private.eli_cita_start(doc,secret);
end $$;
create or replace function private.eli_cita_view(r private.eli_cita, after_n bigint) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('name',r.first_name,'avatar_rev',case when r.avatar is null or r.expires<=now() then 0 else r.avatar_rev end,'service',r.service,'slot',r.slot,'total',r.total,
  'source',r.source,'mode',r.mode,'expired',r.expires<=now(),
  'messages',coalesce((select jsonb_agg(x order by n) from
    (select n,sender,body,sent from private.eli_cita_msg where room=r.id and n>coalesce(after_n,0) order by n limit 100) x),'[]'::jsonb))
$$;
create or replace function public.eli_cita_owner(action text default 'list',room_id uuid default null,
 message text default null,nonce uuid default null,after_n bigint default 0,
 before_time timestamptz default null,before_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r private.eli_cita;
begin
 if auth.uid() is null or auth.uid() is distinct from private.eli_owner_id() or private.eli_control_is_owner() is not true
 then raise exception 'Acceso denegado' using errcode='42501'; end if;
 if action='list' then
   return coalesce((select jsonb_agg(s order by updated desc,id desc) from (
    select id,first_name as name,left(booking::text,8) as ref,
      case when avatar is null or expires<=now() then 0 else avatar_rev end as avatar_rev,source,service,slot,mode,updated,unread,expires<=now() as expired
    from private.eli_cita where before_time is null or (updated,id)<(before_time,before_id)
    order by updated desc,id desc limit 50) s),'[]'::jsonb);
 end if;
 select * into r from private.eli_cita where id=room_id for update;
 if not found then raise exception 'Chat no encontrado'; end if;
 if action='send' then
   if r.expires<=now() or nonce is null or message is null or length(btrim(message)) not between 1 and 900 then raise exception 'No enviado'; end if;
   insert into private.eli_cita_msg(room,sender,body,request) values(r.id,'owner',btrim(message),nonce)
   on conflict do nothing;
   if found then r.mode:='owner'; r.updated:=clock_timestamp(); end if;
 elsif action in ('take','resume') then
   if r.expires<=now() then raise exception 'Sesión cerrada'; end if;
   r.mode:=case when action='take' then 'owner' else 'eli' end;
   r.updated:=clock_timestamp();
 elsif action is distinct from 'read' then raise exception 'Acción inválida'; end if;
 if r.unread>0 or action<>'read' then
  update private.eli_cita set updated=r.updated,mode=r.mode,unread=0 where id=r.id;
 end if;
 return private.eli_cita_view(r,after_n)||jsonb_build_object('booking',r.booking);
end $$;
-- Only a bounded square of raw RGB pixels can cross this interface. No files or URLs.
create function public.eli_cita_foto(secret text, op text default 'read', pixels text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.eli_cita;
begin
 if secret is null or secret !~ '^[0-9a-f]{64}$' then raise exception 'Acceso no disponible'; end if;
 select * into r from private.eli_cita where access_hash=sha256(convert_to(secret,'UTF8')) and expires>now() for update;
 if not found then raise exception 'Acceso no disponible'; end if;
 if op='save' then
   if pixels is null or octet_length(pixels)<>16384 or pixels ~ '[^a-zA-Z0-9+/]' then raise exception 'Foto no válida'; end if;
   if r.avatar_rev>=20 then raise exception 'Límite de fotos'; end if;
   update private.eli_cita set avatar=decode(pixels,'base64'),avatar_rev=avatar_rev+1
    where id=r.id returning * into r;
   update private.eli_cita set avatar=null where expires<=now() and avatar is not null;
 elsif op='remove' then
   update private.eli_cita set avatar=null where id=r.id returning * into r;
 elsif op is distinct from 'read' then raise exception 'Acción inválida'; end if;
 return jsonb_build_object('rev',case when r.avatar is null then 0 else r.avatar_rev end,
  'pixels',case when op='read' then replace(encode(r.avatar,'base64'),chr(10),'') end);
end $$;
revoke all on function public.eli_cita_foto(text,text,text) from public,anon,authenticated;
grant execute on function public.eli_cita_foto(text,text,text) to anon;
create function public.eli_cita_foto_owner(room_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r private.eli_cita;
begin
 if auth.uid() is null or auth.uid() is distinct from private.eli_owner_id() or private.eli_control_is_owner() is not true
 then raise exception 'Acceso denegado' using errcode='42501'; end if;
 select * into r from private.eli_cita where id=room_id and expires>now() and avatar is not null;
 if not found then return '{"rev":0}'; end if;
 return jsonb_build_object('rev',r.avatar_rev,'pixels',replace(encode(r.avatar,'base64'),chr(10),''));
end $$;
revoke all on function public.eli_cita_foto_owner(uuid) from public,anon,authenticated;
grant execute on function public.eli_cita_foto_owner(uuid) to authenticated;
create function private.eli_cita_clear_avatar() returns trigger language plpgsql set search_path='' as $$
begin
 if new.expires<=now() then new.avatar:=null; end if;
 return new;
end $$;
revoke all on function private.eli_cita_clear_avatar() from public,anon,authenticated;
create trigger eli_cita_clear_avatar before update of expires on private.eli_cita
 for each row execute function private.eli_cita_clear_avatar();
notify pgrst,'reload schema';
