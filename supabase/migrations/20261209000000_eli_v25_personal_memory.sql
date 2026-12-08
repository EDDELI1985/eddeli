create table private.eli_client_memory (
 user_id uuid not null references auth.users(id) on delete cascade,
 id uuid not null,
 body text not null check (length(body) between 4 and 700),
 created_at timestamptz not null default now(),
 primary key(user_id,id)
);
alter table private.eli_client_memory enable row level security;
revoke all on private.eli_client_memory from public,anon,authenticated,service_role;

create function public.eli_client_memory(p_action text,p_id uuid default null,p_text text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); query text:=lower(btrim(p_text));
begin
 if actor is null then raise insufficient_privilege; end if;
 if p_action='save' then
  insert into private.eli_client_memory(user_id,id,body) values(actor,p_id,btrim(p_text)) on conflict do nothing;
  return to_jsonb(exists(select 1 from private.eli_client_memory m where m.user_id=actor and m.id=p_id and m.body=btrim(p_text)));
 elsif p_action='edit' then
  update private.eli_client_memory set body=btrim(p_text) where user_id=actor and id=p_id;
  return to_jsonb(found);
 elsif p_action='recall' and length(query) between 4 and 110 then
  return coalesce((select jsonb_agg(to_jsonb(row) order by row.created_at desc) from (
   select m.id,'nota'::text as kind,m.body,m.created_at from private.eli_client_memory m
   where m.user_id=actor and position(query in lower(m.body))>0
   order by m.created_at desc,m.id limit 5
  ) row),'[]'::jsonb);
 end if;
 raise invalid_parameter_value;
end $$;
revoke all on function public.eli_client_memory(text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.eli_client_memory(text,uuid,text) to authenticated;

create or replace function public.whatseli_representative_memory(p_action text,p_id uuid default null,p_kind text default null,p_text text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); query text:=lower(btrim(p_text));
begin
 if actor is null or not private.whatseli_can_manage_agenda()
   or not exists(select 1 from private.whatseli_agenda_checkin_config where user_id=actor)
   then raise insufficient_privilege; end if;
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
end $$;
