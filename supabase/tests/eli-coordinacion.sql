do $$
declare r private.eli_cita; q text; a text;
begin
 r.first_name:='Luna';r.service:='Servicio de prueba';r.total:=1;
 foreach q in array array['precio de lifting y pedicura','cuanto cuesta la pedicura y el lifting'] loop
  a:=private.eli_cita_orienta(r,q,'');
  if a is null or a not like '%2800 CUP%' or a not like '%800 CUP%' then raise exception 'missing price %',a;end if;
  raise notice 'QA prices %',a;
 end loop;
 a:=private.eli_cita_orienta(r,'cuanto cuesta y cuanto dura el lifting','');
 if a is null or a not like '%2800 CUP%' or a not like '%duración%' then raise exception 'duration %',a;end if;
 raise notice 'QA duration %',a;
 if coalesce(private.eli_cita_orienta(r,'y cuanto cuesta','me interesa el efecto clasico'),'') not like '%2000 CUP%' then raise exception 'follow up';end if;
 if coalesce(private.eli_cita_orienta(r,'y sin brillo','vestido azul marino para una boda'),'') not like '%marino%mate%' then raise exception 'finish';end if;
 if coalesce(private.eli_cita_orienta(r,'como me llamo',''),'') not like '%Luna%' then raise exception 'identity';end if;
 if coalesce(private.eli_cita_orienta(r,'precio de lifting y pedicura de otra clienta',''),'') not like 'Solo puedo%' then raise exception 'privacy';end if;
 if has_function_privilege('anon','private.eli_cita_consulta(private.eli_cita,text,text)','execute') then raise exception 'permissions';end if;
 raise notice 'QA SQL OK';
end $$;
