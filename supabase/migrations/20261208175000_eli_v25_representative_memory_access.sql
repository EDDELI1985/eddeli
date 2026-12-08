CREATE OR REPLACE FUNCTION public.whatseli_representative_memory(p_action text, p_id uuid DEFAULT NULL::uuid, p_kind text DEFAULT NULL::text, p_text text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); query text:=lower(btrim(p_text));
begin
 if actor is null or not exists (select 1 from private.whatseli_agenda_checkin_config where user_id=actor)
   or not (private.whatseli_can_manage_agenda() or exists (
     select 1 from private.whatseli_staff_activation a join auth.users u on u.id=a.user_id
     where a.user_id=actor and a.claimed_at is not null and u.email_confirmed_at is not null
       and lower(u.email)='eliannealmenares9@gmail.com'
   )) then raise insufficient_privilege; end if;
 if p_action='save' then
  insert into private.whatseli_representative_memory(user_id,id,kind,body) values(actor,p_id,p_kind,btrim(p_text)) on conflict do nothing;
  return to_jsonb(exists(select 1 from private.whatseli_representative_memory m where m.user_id=actor and m.id=p_id and m.kind=p_kind and m.body=btrim(p_text)));
 elsif p_action='edit' then
  update private.whatseli_representative_memory set body=btrim(p_text) where user_id=actor and id=p_id;
  return to_jsonb(found);
 elsif p_action='complete' then
  update private.whatseli_representative_memory set completed_at=coalesce(completed_at,now()) where user_id=actor and id=p_id and kind='tarea';
  return to_jsonb(found);
 elsif p_action in ('recall','tasks') then
  return coalesce((select jsonb_agg(to_jsonb(row) order by row.created_at desc) from (
   select m.id,m.kind,m.body,m.created_at from private.whatseli_representative_memory m
   where m.user_id=actor and (p_action<>'tasks' or (m.kind='tarea' and m.completed_at is null))
    and (p_action='tasks' or coalesce(query,'')='' or position(query in lower(m.body))>0)
   order by m.created_at desc limit 5
  ) row),'[]'::jsonb);
 end if;
 raise invalid_parameter_value;
end $function$;
