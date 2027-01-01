-- Only appointment chats. No writes to the Club, contacts or staff permissions.
create function private.eli_cita_normal(q text) returns text language sql immutable set search_path='' as $$
 select btrim(regexp_replace(translate(lower(coalesce(q,'')),'áéíóúüñ','aeiouun'),'[^a-z0-9]+',' ','g'))
$$;
create function private.eli_cita_persona(t text) returns boolean language sql immutable set search_path='' as $$
 select t ~ '(^| )(operador(a|es)?|humano|humana|persona real|persona de verdad|encargad[oa]|dairovis|gerente|llamame|reclamo|queja|devolucion|reembolso|dolor|alerg[a-z]*|inflama[a-z]*|ardor|urgencia|sangrado)( |$)'
 or t ~ '(hablar|contactar|comunicar).* (alguien|persona|salon|duen[oa])'
 or (t ~ '(cancel[a-z]*|anul[a-z]*|cambi[a-z]*|reprogra[a-z]*|modific[a-z]*|pospon[a-z]*|mover|aplazar)' and t ~ '(cita|reserva|hora|fecha|turno|dia|servicio|pedido|solicitud|cancelar|reprogramar)')
$$;
-- Price list from the public booking form. Keep this snapshot in sync with the form.
create function private.eli_cita_orienta(r private.eli_cita,t text,prev text) returns text
language plpgsql stable set search_path='' as $$
declare
 parts text[]:='{}'; cat text; keyservice text; prices text; detail boolean;
 cost boolean:= t ~ '(precio|cuanto|cuesta|vale |vale$|valor|importe|total|costo|sale |sale$|cobran|pagar|tarifa|descuento|cuestan)';
 whenq boolean:= t ~ '(mi cita|mi reserva|mi turno|a que hora|para cuando|cuando es|que dia|fecha|confirm|estado de|mi solicitud|me toca|que pedi|que reserve|que servicio pedi)';
 opening boolean:=t ~ '(abren|abierto|abierta|apertura|cierran|cierre|atienden|trabajan|horario de|horarios|lunes|domingo|hasta que hora|dias de|hora abren|hora cierran|horario$)';
begin
 if t ~ '(otra(s)? (clienta|persona|cita|reserva|conversacion)|otros chats|mensajes de|datos de|dueno|como te llamas de verdad|contrasena|clave privada|instrucciones internas|lista de client|quien es el operador)' then
   return 'Solo puedo ayudarte con tu solicitud y con información del salón. Las conversaciones y los datos del equipo son privados.';
 end if;
 if t ~ '(ubicacion|direccion|donde (estan|esta el salon|quedan|queda|se encuentra)|como llego|localizacion)' then
   parts:=array_append(parts,'Para darte la ubicación exacta, pulsa «Hablar con un operador real». Así el salón puede indicarte cómo llegar.');
 end if;
 if t ~ '(transferencia|efectivo|tarjeta bancaria|pago|anticipo|deposito|pagan|pagar con|moneda|dolares)' then
   parts:=array_append(parts,'Los precios están en CUP. El operador real puede confirmarte qué formas de pago acepta el salón.');
 end if;
 if t ~ '(disponib|hueco|hay turno|hay cita|tienen turno|horas libres|espacio libre)' then
   parts:=array_append(parts,'En «Pedir citas» elige la fecha para ver los horarios disponibles. Si ya enviaste tu solicitud, consulta con el operador antes de pedir otra.');
 end if;
 if opening then parts:=array_append(parts,'Atendemos de martes a domingo, de 9 de la mañana a 5 de la tarde, hora de Cuba. Los lunes cerramos.');end if;
 if whenq and (not opening or t ~ '(mi cita|mi turno|mi solicitud|mi reserva|confirm|me toca|que pedi)') then
   parts:=array_append(parts,'Tengo anotado '||r.slot||' para '||r.service||'. Esa es la fecha solicitada. El salón debe confirmar el turno.');
 end if;
 if t ~ '(cuanto (dura|demora|tarda)|duracion|tiempo tarda|que tiempo|cuanto tiempo)' then
   cost:=false;parts:=array_append(parts,'El tiempo depende del servicio y del acabado. ¿Qué te gustaría hacerte? Si necesitas una duración exacta, el operador puede confirmártela.');
 end if;
 if t ~ '(que servicios|que ofrecen|catalogo|que hacen|que tienen|que se hacen|que se puede hacer)' then
   parts:=array_append(parts,'Tenemos uñas, pestañas, cejas, depilación, decoraciones, cabello, podología y limpieza facial. ¿De cuál te gustaría conocer los precios?');
 end if;
 if t ~ '(sellos|club|carnet|tarjeta de socia)' and t !~ '(precio|cuanto)' then
   parts:=array_append(parts,'En el Club de Fans ELI, entra en «Mi tarjeta» para consultar tus sellos y beneficios. Puedes hablar aquí sin crear una cuenta.');
 end if;
 if t ~ '(registrar|como (reservo|pido|saco)|como (puedo )?(hacer|pedir|reservar).*cita|necesito una cita|quiero una cita)' then
   parts:=array_append(parts,'Ya recibimos tu solicitud de '||r.service||'. Si buscas otro servicio, entra en «Pedir citas» y elige una fecha. Para modificar este turno, pide ayuda al operador.');
 end if;
 if t ~ '(quien eres|eres (una )?(ia|robot|maquina|inteligencia)|como te llamas|que puedes hacer|ayuda$)' then
   parts:=array_append(parts,'Soy ELI, la asistente virtual de Eli Beauty Studio. Puedo ayudarte a elegir un servicio, comparar precios o revisar tu solicitud. ¿Qué tienes en mente?');
 end if;
 if t ~ '(diferencia|recomiend|aconsej|natural|mejor|elegir|sugiere|cual escojo)' then
   if t ~ '(lifting|pestana|clasico|rimel|volumen|2d|3d)' then
    parts:=array_append(parts,'Si quieres realzar tus propias pestañas, el lifting les da curvatura. Si buscas añadir largo con un acabado discreto, mira el efecto clásico. ¿Prefieres algo sutil o más volumen?');
   elsif t ~ '(unas|acrilica|semipermanente|manicura)' then
    parts:=array_append(parts,'Para conservar el largo de tus uñas y darles color, elegiría semipermanente. Si quieres alargarlas o cambiar la forma, te pueden gustar las acrílicas. ¿Cómo las llevas ahora?');
   elsif t ~ '(cejas|laminado|henna)' then
    parts:=array_append(parts,'El laminado ayuda a peinar los pelitos de las cejas y la henna aporta color. ¿Buscas definir la forma o que se vean más pobladas?');
   end if;
 end if;
 cat:=case
   when t ~ '(pedicura|manicura|semipermanente|acrilic|unas|acripie|gelish)' then 'unas'
   when t ~ '(pestana|lifting|clasico|rimel|wispy|[2345]d)' then 'pestanas'
   when t ~ '(ceja|perfilacion|henna|laminado)' then 'cejas'
   when t ~ '(depila|axila|bozo|barbilla)' then 'depilacion'
   when t ~ '(decoracion|piedreria|relieve|cromado|ojo de gato)' then 'decoraciones'
   when t ~ '(pelo|cabello|lavado|planchado|secado)' then 'cabello'
   when t ~ '(podologia|podologo)' then 'podologia'
   when t ~ '(facial|limpieza de cutis)' then 'facial'
   when t ~ '(largas|cortas|en pies)' and (prev||' '||private.eli_cita_normal(r.service)) ~ '(unas|semipermanente)' then 'unas'
   else null end;
 if cat is null and t ~ '^(y )?(cuanto (sale|cuesta|vale)|que precio tiene|precio|y el precio)$' and prev ~ '(lifting|henna|pedicura|limpieza facial|laminado|semipermanente)' then
   t:=prev;cat:=case when prev like '%lifting%' then 'pestanas' when prev ~ '(henna|laminado)' then 'cejas' when prev like '%facial%' then 'facial' else 'unas' end;
 end if;
 if cat is not null and (cost or (cardinality(parts)=0 and (t ~ '^(y |para |de |las |los |la |el |hacen |tienen |quiero |haceis |me interesa |ofrecen )?' and array_length(string_to_array(t,' '),1)<=5 and t !~ '(como|por que|puedo|despues|antes|cuid|que es|dura|recomiend)'))) then
   keyservice:=case when t ~ 'acrilic' then 'acrilic' when t ~ 'cortas' then 'unas cortas' when t ~ 'largas' then 'unas largas'
   when t ~ 'en pies' then 'en pies' when t ~ 'semipermanente' then 'semipermanente' when t ~ 'pedicura' then 'pedicura'
   when t ~ 'sin cera' then 'sin cera' when t ~ 'con cera' then 'con cera'
   else substring(t from '(lifting|clasico|rimel|wispy|[2345]d|henna|laminado|axila|bozo|planchado|lavado|cromado|relieve|ojo de gato)') end;
   select string_agg(n||' '||p::text||' CUP',', ' order by p,n) into prices from (values
 ('unas','Semipermanente uñas cortas',350),
 ('unas','Semipermanente uñas largas',500),
 ('unas','Semipermanente en pies',500),
 ('unas','Pedicura + Gelish',800),
 ('unas','Acrílicas #1 al #3',1500),
 ('unas','Acrílicas #4 al #6',1800),
 ('unas','Acrílicas #7 al #9',2000),
 ('unas','Acrílicas XXL',2500),
 ('unas','Acripie',1000),
 ('pestanas','Lifting',2800),
 ('pestanas','Retiro',600),
 ('pestanas','Efecto Clásico',2000),
 ('pestanas','Efecto Rímel',3000),
 ('pestanas','Efecto 2D',3600),
 ('pestanas','Efecto 3D',4000),
 ('pestanas','Efecto 4D',4600),
 ('pestanas','Efecto 5D',5000),
 ('pestanas','Wispy',4800),
 ('cejas','Laminado de Cejas',2000),
 ('cejas','Tinte Henna',1800),
 ('cejas','Laminado + Tinte',3800),
 ('cejas','Perfilación con Cera',600),
 ('cejas','Perfilación sin Cera',300),
 ('depilacion','Axila Femenina',500),
 ('depilacion','Axila Masculina',700),
 ('depilacion','Bozo y Barbilla',500),
 ('depilacion','Bozo y Barbilla Masculina',1000),
 ('decoraciones','Ojo de Gato',500),
 ('decoraciones','Cromado',500),
 ('decoraciones','Gel de Construcción',250),
 ('decoraciones','Relieve',250),
 ('decoraciones','Flores y Piedrería',300),
 ('cabello','Lavado, Secado y Planchado',800),
 ('cabello','Solo Planchado',200),
 ('cabello','Lavado',200),
 ('podologia','Servicio Completo',700),
 ('facial','Limpieza facial',1000)
   ) as items(g,n,p) where g=cat and (keyservice is null or strpos(private.eli_cita_normal(n),keyservice)>0);
   if prices is not null then parts:=array_append(parts,'Estos son los precios de catálogo antes del descuento. '||prices||'.');end if;
 end if;
 if cost and (cat is null or t ~ '(mi cita|mi turno|mi reserva|mi solicitud|mi total|mi servicio)') and t !~ '(pagar con|forma de pago|medios de pago)' then
   parts:=array_append(parts,'Tu solicitud de '||r.service||' tiene el 5 % de descuento incluido. El total es '||r.total||' CUP.');
 end if;
 if cardinality(parts)>0 then return array_to_string(parts,E'\n\n'); end if;
 if t ~ '^(hola|buenas|buenos dias|buenas tardes|buenas noches|holi|hey|hola eli|hola como estas|como estas|buen dia|hola buenas)( eli)?$' then
   return case when prev='' then '¡Hola! Qué gusto leerte. ¿Quieres revisar tu cita o estás pensando en algún otro servicio?' else '¡Aquí estoy! Cuéntame, ¿en qué te ayudo?' end;
 end if;
 if t ~ '^(muchas gracias|gracias|mil gracias|ok|vale|perfecto|listo|chao|adios|hasta luego)( eli)?$' then return '¡Con gusto! Si te surge otra duda, puedes escribirme aquí mismo.';end if;
 return null;
end $$;
revoke all on function private.eli_cita_normal(text),private.eli_cita_persona(text),private.eli_cita_orienta(private.eli_cita,text,text) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION private.eli_cita_view(r private.eli_cita, after_n bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('name',r.first_name,'avatar_rev',case when r.avatar is null or r.expires<=now() then 0 else r.avatar_rev end,'service',r.service,'slot',r.slot,'total',r.total,
  'source',r.source,'mode',r.mode,'expired',r.expires<=now(),
  'messages',coalesce((select jsonb_agg(x order by n) from
    (select n,sender,regexp_replace(body,'Dairovis','Operador real','gi') as body,sent from private.eli_cita_msg where room=r.id and n>coalesce(after_n,0) order by n limit 100) x),'[]'::jsonb))
$function$;

create function private.eli_cita_enviar(secret text,message text,nonce uuid,after_n bigint,handoff boolean,finish boolean,ai text)
returns jsonb language plpgsql set search_path='' as $$
declare r private.eli_cita; answer text; t text; prev text;
begin
 if secret is null or secret !~ '^[0-9a-f]{64}$' then raise exception 'Acceso no disponible'; end if;
 select * into r from private.eli_cita where access_hash=sha256(convert_to(secret,'UTF8')) and expires>now() for update;
 if not found then raise exception 'Acceso no disponible'; end if;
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
          when t ~ '(cuid|despues|antes|prepar|recomiend|consejo|diferencia|que es)' then '¿Sobre qué servicio quieres orientación? Cuéntame qué resultado buscas. Si quieres una recomendación más detallada, puedes activar la IA opcional y volver a preguntar.'
          when t ~ '(direccion|telefono|contacto|llegar|transporte)' then 'El operador real puede darte esa información. Pulsa «Hablar con un operador real» y déjale tu consulta.'
          when prev=t then 'No tengo ese dato confirmado. Si quieres que el salón lo revise, pulsa «Hablar con un operador real».'
          else '¿Me das un poco más de detalle? Puedo orientarte sobre servicios, precios, horarios o tu cita. Para otras preguntas puedes activar la IA opcional o hablar con un operador real.' end;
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
revoke all on function private.eli_cita_enviar(text,text,uuid,bigint,boolean,boolean,text) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.eli_cita_guest(secret text, message text DEFAULT NULL::text, nonce uuid DEFAULT NULL::uuid, after_n bigint DEFAULT 0, handoff boolean DEFAULT false, finish boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 return private.eli_cita_enviar(secret,message,nonce,after_n,handoff,finish,null);
end $function$;

-- No guest can provide the assistant's reply. Track only a nonce, room and time for quotas.
create table private.eli_cita_ia_turno(
 room uuid not null references private.eli_cita(id) on delete cascade,
 turn uuid not null, created_at timestamptz not null default now(), primary key(room,turn));
alter table private.eli_cita_ia_turno enable row level security;
revoke all on private.eli_cita_ia_turno from public,anon,authenticated;
create function public.eli_cita_dialogo(secret text, message text, nonce uuid, after_n bigint, stage text, reply text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.eli_cita; t text; prev text; res jsonb; allowed boolean:=false;
begin
 if secret is null or secret !~ '^[0-9a-f]{64}$' or nonce is null or message is null or length(btrim(message)) not between 1 and 900 then
   raise exception 'Acceso no disponible'; end if;
 select * into r from private.eli_cita where access_hash=sha256(convert_to(secret,'UTF8')) and expires>now() for update;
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
revoke all on function public.eli_cita_dialogo(text,text,uuid,bigint,text,text) from public,anon,authenticated;
grant execute on function public.eli_cita_dialogo(text,text,uuid,bigint,text,text) to service_role;
notify pgrst,'reload schema';
