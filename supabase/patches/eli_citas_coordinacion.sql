-- Only for WhatsEli after eli_cita_dispositivo. Keep the existing catalogue
-- and all ownership, quota, replay, operator and confirmation checks.
begin;
create or replace function private.eli_cita_consulta(r private.eli_cita,t text,prev text)
returns text language plpgsql stable security invoker set search_path='' as $$
declare
 original text:=private.eli_cita_orienta_base(r,t,prev);
 part text; item text; found text[]:='{}'; result text; extras text;
 price boolean:=t ~ '(^| )(precios?|cuanto (cuestan?|valen?|sale[n]?|cobran)|costo|importe|tarifas?)( |$)';
 duration boolean:=t ~ '(cuanto (dura|demora|tarda)|duracion|que tiempo|cuanto tiempo)';
 services text:='(lifting|efecto clasico|clasico|rimel|wispy|[2345]d|henna|laminado|semipermanente|pedicura|acrilicas?|limpieza facial|perfilacion (sin|con) cera|axila|bozo|planchado|lavado|cromado|relieve|ojo de gato)';
begin
 if original like 'Solo puedo ayudarte con tu solicitud%' or private.eli_cita_persona(t) or
    t ~ '(mi cita|mi reserva|mi servicio|mi total|mi turno|mi solicitud|mi pedido|mi descuento|otra persona|otra clienta|operador|pago|cita confirmada)' then return original; end if;
 if t ~ '^(y )?(sin brillo|mate|lo prefiero mate|las prefiero mate)$' and prev ~ '(esmalte|manicura|unas|color|vestido|boda)' then
  return case when prev ~ 'azul (marino|oscuro)' then 'Con azul marino elegiría un esmalte marfil mate o un rosa suave, ambos sin brillo.'
   else 'Para las uñas elegiría un esmalte mate, sin brillo. ¿Prefieres un tono suave o intenso?' end;
 end if;
 if t ~ '^(y )?(cuanto (cuesta|vale|sale)|que precio tiene|precio)$' then
   if prev ~ services then t:=prev; price:=true; else return original;end if;
 end if;
 if not price or t !~ services or t ~ '(^| )(no|excepto|menos|descarta|evita)( |$)' then return original;end if;
 -- Extract service phrases locally, then ask the existing catalogue for each one.
 for part in select hit[1] from regexp_matches(t,services,'g') as hit loop
  item:=private.eli_cita_orienta_base(r,'precio de '||case when part='semipermanente' and t ~ '(cortas|largas|en pies)' then
        part||' '||substring(t from '(cortas|largas|en pies)') else part end,'');
  if item like 'Estos son los precios de catálogo antes del descuento.%' then
   item:=replace(item,'Estos son los precios de catálogo antes del descuento. ','');
   if not item=any(found) then found:=array_append(found,item); end if;
  end if;
 end loop;
 if cardinality(found)=0 then return original;end if;
 if cardinality(found)=1 and not duration and original like 'Estos son los precios de catálogo%' then return original;end if;
 result:='Estos son los precios de catálogo antes del descuento. '||array_to_string(found,E'\n');
 if duration then result:=result||E'\nLa duración depende del servicio y del acabado. El operador real puede confirmarte el tiempo exacto.';end if;
 if t ~ '(disponib|hueco|abren|horarios|direccion|ubicacion|horas libres)' then
  extras:=split_part(split_part(original,'Estos son los precios de catálogo',1),'El tiempo depende del servicio',1);
  if nullif(btrim(extras),'') is not null and extras not like 'Tu solicitud%' then result:=result||E'\n'||btrim(extras);end if;
 end if;
 if length(result)>890 then return 'Para darte los precios completos, ¿qué dos servicios quieres comparar primero?';end if;
 return result;
end $$;
revoke all on function private.eli_cita_consulta(private.eli_cita,text,text) from public,anon,authenticated,service_role;

create or replace function private.eli_cita_orienta(r private.eli_cita,t text,prev text)
returns text language plpgsql stable set search_path='' as $$
declare nombre text:=split_part(btrim(r.first_name),' ',1); extra text;
begin
 if t ~ '(^| )(quien soy( yo)?|como me llamo|cual es mi nombre|sabes mi nombre|recuerdas mi nombre|me reconoces|me recuerdas|te acuerdas de mi)( |$)'
    and t !~ '(otra persona|otras? clientas?|otros? chats?|mensajes de|datos de|operador|contrasena|clave privada|instrucciones)' then
   if nombre is null or nombre in ('','Clienta') then
     return 'Tengo aquí tu cita de '||r.service||'. ¿Cómo prefieres que te llame?';
   end if;
   if t ~ '(mi cita|mi reserva|mi turno|a que hora|cuando es|que dia|fecha|precio|cuanto cuesta)' then
     extra:=private.eli_cita_consulta(r,t,prev);
   end if;
   return '¡Hola, '||nombre||'! '||coalesce(extra,'Estamos en el chat de tu cita de '||r.service||'. ¿En qué te ayudo?');
 end if;
 return private.eli_cita_consulta(r,t,prev);
end $$;
revoke all on function private.eli_cita_orienta(private.eli_cita,text,text) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
