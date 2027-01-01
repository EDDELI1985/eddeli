-- WhatsEli. The general inbox can inspect these rooms only through the owner RPC.
begin;
create table private.eli_cita(
 id uuid primary key default gen_random_uuid(), source text not null check(source in ('club','carnet','estudio')),
 booking uuid not null, unique(source,booking), access_hash bytea unique not null,
 first_name text not null, service text not null, slot text not null, total numeric(12,2) not null,
 mode text not null default 'eli' check(mode in ('eli','waiting','owner')),
 updated timestamptz not null default now(), expires timestamptz not null default now()+interval '24 hours',
 unread int not null default 1
);
create table private.eli_cita_msg(
 n bigint generated always as identity primary key,
 room uuid references private.eli_cita(id) on delete cascade not null,
 sender text not null check(sender in ('guest','eli','owner')),
 body text not null, sent timestamptz not null default clock_timestamp(),
 request uuid, unique(room,sender,request)
);
create index eli_cita_by_room on private.eli_cita_msg(room,n);
create index eli_cita_updated on private.eli_cita(updated desc);
alter table private.eli_cita enable row level security;
alter table private.eli_cita_msg enable row level security;
revoke all on private.eli_cita,private.eli_cita_msg from public,anon,authenticated;
create function private.eli_cita_start(doc jsonb, secret text) returns boolean
language plpgsql set search_path='' as $$
declare r private.eli_cita; h bytea;
begin
 if secret is null or secret !~ '^[0-9a-f]{64}$' then return false; end if;
 h:=sha256(convert_to(secret,'UTF8'));
 insert into private.eli_cita(source,booking,access_hash,first_name,service,slot,total)
 values(doc->>'source',(doc->>'booking')::uuid,h,left(doc->>'name',40),left(doc->>'service',120),
 coalesce(nullif(left(doc->>'slot',120),''),'Por acordar'),(doc->>'total')::numeric)
 on conflict do nothing returning * into r;
 if not found then
   return exists(select 1 from private.eli_cita where access_hash=h and expires>now()
     and source=doc->>'source' and booking=(doc->>'booking')::uuid);
 end if;
 insert into private.eli_cita_msg(room,sender,body) values(r.id,'eli',
 '¡Hola, '||r.first_name||'! Soy ELI, la asistente virtual de Eli Beauty Studio. Recibí tu solicitud de '||r.service||
 ' para '||r.slot||'. '||case when r.source='estudio' then 'La reserva está guardada.' else 'Falta que el salón confirme el turno.' end||
 ' ¿En qué te puedo ayudar?');
 return true;
end $$;
revoke all on function private.eli_cita_start(jsonb,text) from public,anon,authenticated;
create function public.eli_cita_bridge(doc jsonb,secret text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if doc->>'source' in ('club','carnet') then return private.eli_cita_start(doc,secret); end if;
 return false;
end $$;
revoke all on function public.eli_cita_bridge(jsonb,text) from public,anon,authenticated;
grant execute on function public.eli_cita_bridge(jsonb,text) to service_role;
create function public.eli_cita_estudio(booking_id uuid,secret text) returns boolean
language plpgsql security definer set search_path='' as $$
declare doc jsonb;
begin
 select jsonb_build_object('source','estudio','booking',id,'name',split_part(trim(nombre),' ',1),
 'service',servicio,'slot',to_char(fecha+hora,'DD/MM/YYYY HH24:MI'),'total',total)
 into doc from public.estudio_reservas where id=booking_id and titular=auth.uid() and creado_en>now()-interval '30 minutes';
 if not found then return false; end if;
 return private.eli_cita_start(doc,secret);
end $$;
revoke all on function public.eli_cita_estudio(uuid,text) from public,anon,authenticated;
grant execute on function public.eli_cita_estudio(uuid,text) to authenticated;
create function private.eli_cita_view(r private.eli_cita, after_n bigint) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('name',r.first_name,'service',r.service,'slot',r.slot,'total',r.total,
  'source',r.source,'mode',r.mode,'expired',r.expires<=now(),
  'messages',coalesce((select jsonb_agg(x order by n) from
    (select n,sender,body,sent from private.eli_cita_msg where room=r.id and n>coalesce(after_n,0) order by n limit 100) x),'[]'::jsonb))
$$;
revoke all on function private.eli_cita_view(private.eli_cita,bigint) from public,anon,authenticated;
create function public.eli_cita_guest(secret text, message text default null, nonce uuid default null,
 after_n bigint default 0, handoff boolean default false, finish boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r private.eli_cita; answer text; t text; need boolean:=false;
begin
 if secret is null or secret !~ '^[0-9a-f]{64}$' then raise exception 'Acceso no disponible'; end if;
 select * into r from private.eli_cita where access_hash=sha256(convert_to(secret,'UTF8')) and expires>now() for update;
 if not found then raise exception 'Acceso no disponible'; end if;
 if finish then update private.eli_cita set expires=now() where id=r.id; return '{"closed":true}'; end if;
 if handoff then message:='Quiero hablar con Dairovis.'; end if;
 if message is not null then
  message:=btrim(message);
  if nonce is null or length(message) not between 1 and 900 then raise exception 'Revisa tu mensaje'; end if;
  if exists(select from private.eli_cita_msg where room=r.id and sender='guest' and request=nonce) then
    return private.eli_cita_view(r,after_n);
  end if;
  if (select count(*) from private.eli_cita_msg where room=r.id and sender='guest' and sent>now()-interval '1 minute')>=12
    then raise exception 'Espera un minuto'; end if;
  insert into private.eli_cita_msg(room,sender,body,request) values(r.id,'guest',message,nonce);
  if r.mode='eli' then
    t:=translate(lower(message),'áéíóú','aeiou');
    if handoff or t ~ '(humano|persona|dairovis|encargad|duen[oa]|dueñ[oa]|atencion|llamame|cambia|modific|cancel|reprogram|queja|devolucion|dolor|alerg)' then need:=true;
    elsif t ~ '(precio|cuanto|importe|valor|cuesta|total)' then answer:='El total registrado para '||r.service||' es de '||r.total||' CUP.';
    elsif t ~ '(hora|cuando|fecha|turno|dia|confirm|estado)' then answer:='Tengo anotado '||r.slot||' para '||r.service||'. '||
      case when r.source='estudio' then 'Tu reserva se guardó.' else 'Al registrarse quedó pendiente de confirmación.' end;
    elsif t ~ '^(hola|buenos dias|buenas tardes|buenas noches|gracias|muchas gracias)[!. ]*$' then answer:='¡Con gusto! Puedes preguntarme por el horario o el importe de tu solicitud, o hablar con Dairovis.';
    else need:=true;
    end if;
    if need then r.mode:='waiting'; answer:='He dejado tu consulta pendiente para Dairovis. Puedes seguir escribiendo aquí. Tu cita sigue igual.'; end if;
    insert into private.eli_cita_msg(room,sender,body) values(r.id,'eli',answer);
  end if;
  update private.eli_cita set updated=clock_timestamp(),mode=r.mode,unread=unread+1 where id=r.id;
 end if;
 return private.eli_cita_view(r,after_n);
end $$;
revoke all on function public.eli_cita_guest(text,text,uuid,bigint,boolean,boolean) from public,authenticated;
grant execute on function public.eli_cita_guest(text,text,uuid,bigint,boolean,boolean) to anon;
create function public.eli_cita_owner(action text default 'list',room_id uuid default null,
 message text default null,nonce uuid default null,after_n bigint default 0,
 before_time timestamptz default null,before_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r private.eli_cita;
begin
 if auth.uid() is null or auth.uid() is distinct from private.eli_owner_id() or private.eli_control_is_owner() is not true
 then raise exception 'Acceso denegado' using errcode='42501'; end if;
 if action='list' then
   return coalesce((select jsonb_agg(s order by updated desc,id desc) from (
    select id,first_name as name,source,service,slot,mode,updated,unread,expires<=now() as expired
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
revoke all on function public.eli_cita_owner(text,uuid,text,uuid,bigint,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.eli_cita_owner(text,uuid,text,uuid,bigint,timestamptz,uuid) to authenticated;
commit;
