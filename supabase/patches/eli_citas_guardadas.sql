-- WhatsEli only. No changes to Club, booking tables, passwords or identity providers.
-- The original public invitation is replaced under a room lock when claimed.
create table private.eli_cita_pase(
 room uuid primary key references private.eli_cita(id) on delete cascade,
 digest bytea unique not null, until_at timestamptz not null, made timestamptz not null default now()
);
create table private.eli_cita_titular(
 room uuid primary key references private.eli_cita(id) on delete cascade,
 uid uuid not null references auth.users(id) on delete cascade, linked timestamptz not null default now()
);
create index eli_cita_mias on private.eli_cita_titular(uid);
create table private.eli_cita_sesion(
 digest bytea primary key, room uuid not null references private.eli_cita_titular(room) on delete cascade,
 sid uuid not null, until_at timestamptz not null
);
create index eli_cita_sid on private.eli_cita_sesion(room,sid);
create table private.eli_cita_intentos(
 uid uuid primary key references auth.users(id) on delete cascade,
 since_at timestamptz not null, attempts int not null
);
alter table private.eli_cita_pase enable row level security;
alter table private.eli_cita_titular enable row level security;
alter table private.eli_cita_sesion enable row level security;
alter table private.eli_cita_intentos enable row level security;
revoke all on private.eli_cita_pase,private.eli_cita_titular,private.eli_cita_sesion,private.eli_cita_intentos from public,anon,authenticated;

create function private.eli_cita_identidad(u uuid, s uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from auth.sessions a join auth.users b on b.id=a.user_id
   where a.id=s and a.user_id=u and (a.not_after is null or a.not_after>now())
     and b.email_confirmed_at is not null and b.is_anonymous is not true and b.deleted_at is null
     and (b.banned_until is null or b.banned_until<=now()))
$$;
-- Resolve a short-lived, in-memory capability only while the issuing Auth session is still valid.
-- The permanent room marker is never a valid guest credential.
create function private.eli_cita_acceso(h bytea) returns bytea language sql stable set search_path='' as $$
 select case when exists(select from private.eli_cita r join private.eli_cita_titular l on l.room=r.id where r.access_hash=h)
 then null else coalesce((select r.access_hash from private.eli_cita_sesion k join private.eli_cita_titular l on l.room=k.room
 join private.eli_cita r on r.id=l.room where k.digest=h and k.until_at>now() and private.eli_cita_identidad(l.uid,k.sid)),h) end
$$;
create function private.eli_cita_desvincula() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update private.eli_cita set expires=now() where id=old.room;
 return old;
end $$;
create trigger eli_cita_desvincula after delete on private.eli_cita_titular for each row execute function private.eli_cita_desvincula();
revoke all on function private.eli_cita_acceso(bytea),private.eli_cita_identidad(uuid,uuid),private.eli_cita_desvincula() from public,anon,authenticated;

create function public.eli_cita_pase(secret text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.eli_cita; pin text; deadline timestamptz;
begin
 if secret is null or secret !~ '^[a-f0-9]{64}$' then raise exception 'Acceso no disponible'; end if;
 select * into r from private.eli_cita where access_hash=sha256(convert_to(secret,'UTF8')) and expires>now() and source='club' for update;
 if not found or exists(select from private.eli_cita_titular where room=r.id) then raise exception 'Acceso no disponible'; end if;
 if exists(select from private.eli_cita_pase where room=r.id and made>now()-interval '10 seconds') then return '{"wait":true}'; end if;
 pin:=upper(left(replace(gen_random_uuid()::text,'-',''),12)||right(gen_random_uuid()::text,4));
 deadline:=least(r.expires,now()+interval '30 minutes');
 delete from private.eli_cita_pase where until_at<=now();
 insert into private.eli_cita_pase(room,digest,until_at) values(r.id,sha256(convert_to(pin,'UTF8')),deadline)
 on conflict(room) do update set digest=excluded.digest,until_at=excluded.until_at,made=now();
 return jsonb_build_object('code',pin,'until',deadline);
end $$;
revoke all on function public.eli_cita_pase(text) from public,anon,authenticated;
grant execute on function public.eli_cita_pase(text) to anon;

create function public.eli_cita_mia(op text default 'list', pin text default null, room_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); s uuid:=nullif(auth.jwt()->>'session_id','')::uuid; h bytea; rid uuid;
 n int; temp_key text; ex timestamptz; t text;
begin
 if not private.eli_cita_identidad(u,s) then raise exception 'Confirma tu cuenta' using errcode='42501';end if;
 if op='list' then
   return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'service',r.service,'slot',r.slot,'ref',left(r.booking::text,8)) order by r.updated desc)
     from private.eli_cita_titular l join private.eli_cita r on r.id=l.room where l.uid=u and r.expires>now()),'[]'::jsonb);
 elsif op='claim' then
   insert into private.eli_cita_intentos as a values (u,now(),1)
   on conflict(uid) do update set
    attempts=case when a.since_at<=now()-interval '5 minutes' then 1 else least(a.attempts+1,7) end,
    since_at=case when a.since_at<=now()-interval '5 minutes' then now() else a.since_at end returning attempts into n;
   if n>6 then return '{"wait":true}'; end if;
   if pin is null or octet_length(pin)>36 then return '{"invalid":true}';end if;
   t:=upper(translate(pin,' -',''));
   if t !~ '^[0-9A-F]{16}$' then return '{"invalid":true}';end if;
   h:=sha256(convert_to(t,'UTF8'));
   select r.id into rid from private.eli_cita r join private.eli_cita_pase p on r.id=p.room
    where p.digest=h and p.until_at>now() and r.expires>now() and r.source='club' for update of r;
   if not found then return '{"invalid":true}';end if;
   delete from private.eli_cita_pase where room=rid and digest=h and until_at>clock_timestamp();
   if not found then return '{"invalid":true}';end if;
   insert into private.eli_cita_titular(room,uid) values(rid,u);
   update private.eli_cita set access_hash=sha256(convert_to(gen_random_uuid()::text||gen_random_uuid()::text,'UTF8')),
      expires='infinity'::timestamptz where id=rid;
   delete from private.eli_cita_intentos where uid=u;
   return jsonb_build_object('id',rid);
 elsif op='open' then
   select r.id into rid from private.eli_cita_titular l join private.eli_cita r on r.id=l.room
    where l.uid=u and r.id=room_id and r.expires>now() for update of r;
   if not found then raise exception 'Acceso no disponible' using errcode='42501'; end if;
   delete from private.eli_cita_sesion where until_at<=now();
   if (select count(*) from private.eli_cita_sesion where room=rid and sid=s)>=6 then
    delete from private.eli_cita_sesion where digest=(select digest from private.eli_cita_sesion where room=rid and sid=s order by until_at limit 1);
   end if;
   temp_key:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
   ex:=now()+interval '15 minutes';
   insert into private.eli_cita_sesion values(sha256(convert_to(temp_key,'UTF8')),rid,s,ex);
   return jsonb_build_object('access',temp_key);
 end if;
 raise exception 'Acción inválida';
end $$;
revoke all on function public.eli_cita_mia(text,text,uuid) from public,anon,authenticated;
grant execute on function public.eli_cita_mia(text,text,uuid) to authenticated;

create or replace function private.eli_cita_enviar(secret text,message text,nonce uuid,after_n bigint,handoff boolean,finish boolean,ai text)
returns jsonb language plpgsql set search_path='' as $$
declare r private.eli_cita; answer text; t text; prev text;
begin
 if secret is null or secret !~ '^[0-9a-f]{64}$' then raise exception 'Acceso no disponible'; end if;
 select * into r from private.eli_cita where access_hash=private.eli_cita_acceso(sha256(convert_to(secret,'UTF8'))) and expires>now() for update;
 if not found then raise exception 'Acceso no disponible'; end if;
 if finish and exists(select from private.eli_cita_titular where room=r.id) then return '{"closed":true}'; end if;
 if finish then update private.eli_cita set expires=now() where id=r.id; return '{"closed":true}'; end if;
 if handoff then message:='Quiero hablar con un operador real.'; end if;
 if message is not null then
  message:=btrim(message);
  if nonce is null or length(message) not between 1 and 900 then raise exception 'Revisa tu mensaje'; end if;
  if exists(select from private.eli_cita_msg where room=r.id and sender='guest' and request=nonce) then
    return private.eli_cita_view(r,after_n);
  end if;
  if (select count(*) from private.eli_cita_msg where room=r.id and sender='guest' and sent>now()-interval '1 minute')>=12
    then raise exception 'Espera un minuto'; end if;
  t:=private.eli_cita_normal(message);
  select private.eli_cita_normal(body) into prev from private.eli_cita_msg where room=r.id and sender='guest' order by n desc limit 1;
  prev:=coalesce(prev,'');
  insert into private.eli_cita_msg(room,sender,body,request) values(r.id,'guest',message,nonce);
  if r.mode='waiting' and t in ('volver a eli','quiero volver a eli','seguir con eli','hablar con eli') then
    r.mode:='eli';answer:='¡Aquí estoy de nuevo! ¿Qué te gustaría saber?';
  elsif r.mode='eli' then
    if handoff or private.eli_cita_persona(t) then
      r.mode:='waiting';
      answer:='Tu consulta quedó pendiente para el operador real. Puedes dejarle los detalles aquí. Tu cita sigue igual.';
    else
      answer:=private.eli_cita_orienta(r,t,prev);
      if answer is null and ai is not null and length(ai) between 2 and 900 then answer:=ai; end if;
      if answer is null then
        answer:=case
          when t ~ '(azul marino|azul oscuro)' and t ~ '(color|esmalte|unas|vestido|boda)' then 'Con azul marino elegiría un tono marfil si buscas algo suave, o borgoña si quieres contraste. ¿Te gustan más los acabados discretos o con brillo?'
          when t ~ '(color|esmalte|manicura|diseno)' and t ~ '(boda|evento|fiesta|vestido|elegante)' then 'Un rosa lechoso queda delicado y una francesa fina se ve elegante en uñas cortas. ¿De qué color será tu ropa?'
          when t ~ '(pestana|lifting|cejas)' and t ~ '(prepar|antes|llegar)' then 'Si puedes, ven sin maquillaje en la zona que vamos a trabajar. ¿Vienes para cejas o pestañas?'
          when t ~ '(pestana|lifting|extension)' then 'Para un resultado discreto puedes elegir el efecto clásico. Si prefieres realzar solo tus pestañas naturales, considera el lifting. ¿Qué acabado te gustaría?'
          when t ~ '(color|esmalte|manicura|unas|diseno)' then 'Si buscas algo fácil de combinar, un rosa suave o una francesa fina funcionan muy bien. ¿Prefieres un acabado natural o algo que destaque?'
          when t ~ '(cuid|despues|antes|prepar|recomiend|consejo|diferencia|que es)' then 'Cuéntame un poquito más. ¿Sobre qué servicio quieres orientación y qué resultado buscas?'
          when t ~ '(direccion|telefono|contacto|llegar|transporte)' then 'El operador real puede darte esa información. Pulsa «Hablar con un operador real» y déjale tu consulta.'
          when prev=t then 'No tengo ese dato confirmado. Si quieres que el salón lo revise, pulsa «Hablar con un operador real».'
          else '¿Me das un poco más de detalle? Puedo orientarte sobre servicios, precios, horarios o tu cita. También puedes hablar con un operador real.' end;
      end if;
    end if;
  end if;
  if answer is not null then
    insert into private.eli_cita_msg(room,sender,body) values(r.id,'eli',answer);
  end if;
  update private.eli_cita set updated=clock_timestamp(),mode=r.mode,unread=unread+1 where id=r.id;
 end if;
 return private.eli_cita_view(r,after_n);
end $$;

create or replace function public.eli_cita_foto(secret text, op text default 'read', pixels text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.eli_cita;
begin
 if secret is null or secret !~ '^[0-9a-f]{64}$' then raise exception 'Acceso no disponible'; end if;
 select * into r from private.eli_cita where access_hash=private.eli_cita_acceso(sha256(convert_to(secret,'UTF8'))) and expires>now() for update;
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

create or replace function public.eli_cita_dialogo(secret text, message text, nonce uuid, after_n bigint, stage text, reply text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.eli_cita; t text; prev text; res jsonb; allowed boolean:=false;
begin
 if secret is null or secret !~ '^[0-9a-f]{64}$' or nonce is null or message is null or length(btrim(message)) not between 1 and 900 then
   raise exception 'Acceso no disponible'; end if;
 select * into r from private.eli_cita where access_hash=private.eli_cita_acceso(sha256(convert_to(secret,'UTF8'))) and expires>now() for update;
 if not found then raise exception 'Acceso no disponible';end if;
 if stage='begin' then
   t:=private.eli_cita_normal(message);
   select private.eli_cita_normal(body) into prev from private.eli_cita_msg where room=r.id and sender='guest' order by n desc limit 1;
   if r.mode<>'eli' or private.eli_cita_persona(t) or
    private.eli_cita_orienta(r,t,coalesce(prev,'')) is not null or
    exists(select from private.eli_cita_msg where room=r.id and sender='guest' and request=nonce) or
    exists(select 1 from regexp_split_to_table(private.eli_cita_normal(r.first_name),' ') w where length(w)>2 and strpos(' '||t||' ',' '||w||' ')>0)
    then return '{"allowed":false}'; end if;
   perform pg_advisory_xact_lock(17491521,1702);
   delete from private.eli_cita_ia_turno where created_at<now()-interval '24 hours';
   if (select count(*) from private.eli_cita_ia_turno)>=80 or
     (select count(*) from private.eli_cita_ia_turno where room=r.id)>=10 or
     (select count(*) from private.eli_cita_ia_turno where room=r.id and created_at>now()-interval '1 minute')>=3 then
     return '{"allowed":false}';end if;
   insert into private.eli_cita_ia_turno(room,turn) values(r.id,nonce) on conflict do nothing;
   allowed:=found;
   return jsonb_build_object('allowed',allowed);
 elsif stage='finish' then
   if not exists(select from private.eli_cita_ia_turno where room=r.id and turn=nonce and created_at>now()-interval '30 seconds') then
     raise exception 'Acceso no disponible';end if;
   return private.eli_cita_enviar(secret,message,nonce,after_n,false,false,reply);
 end if;
 raise exception 'Acceso no disponible';
end $$;
notify pgrst,'reload schema';
