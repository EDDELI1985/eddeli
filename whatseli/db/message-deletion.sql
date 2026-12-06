alter table public.whatseli_direct_messages add column revoked_at timestamptz;
grant select(revoked_at) on public.whatseli_direct_messages to authenticated;
create table private.whatseli_hidden_messages (
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('dm','eli')),
 message_id bigint not null,
 hidden_at timestamptz not null default now(),
 primary key(user_id,kind,message_id)
);
alter table private.whatseli_hidden_messages enable row level security;
revoke all on private.whatseli_hidden_messages from public,anon,authenticated;
create function private.whatseli_message_visible(p_kind text,p_id bigint)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not exists(select 1 from private.whatseli_hidden_messages h where h.user_id=auth.uid() and h.kind=p_kind and h.message_id=p_id)
$$;
revoke all on function private.whatseli_message_visible(text,bigint) from public,anon,authenticated;
grant execute on function private.whatseli_message_visible(text,bigint) to authenticated;
create policy whatseli_dm_not_hidden on public.whatseli_direct_messages as restrictive for select to authenticated using (private.whatseli_message_visible('dm',id));
create policy whatseli_eli_not_hidden on public.whatseli_messages as restrictive for select to authenticated using (private.whatseli_message_visible('eli',id));
create function private.whatseli_delete_message(p_kind text,p_id bigint,p_everyone boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); owner_id uuid;
begin
 if uid is null or p_id is null or p_everyone is null then raise exception 'Solicitud no autorizada' using errcode='42501';end if;
 if p_kind='dm' then
  select m.sender_id into owner_id from public.whatseli_direct_messages m join public.whatseli_threads t on t.id=m.thread_id where m.id=p_id and (uid=t.a or uid=t.b);
  if not found then raise exception 'Mensaje no disponible' using errcode='42501';end if;
  if p_everyone then
   if owner_id<>uid then raise exception 'Solo puedes eliminar para todos tus propios mensajes' using errcode='42501';end if;
   update public.whatseli_direct_messages set body='Mensaje eliminado',revoked_at=now() where id=p_id and sender_id=uid and revoked_at is null;
   return true;
  end if;
 elsif p_kind='eli' then
  if p_everyone or not exists(select 1 from public.whatseli_messages m where m.id=p_id and m.user_id=uid) then raise exception 'Mensaje no disponible' using errcode='42501';end if;
 else raise exception 'Tipo de mensaje inválido' using errcode='22023';end if;
 insert into private.whatseli_hidden_messages(user_id,kind,message_id) values(uid,p_kind,p_id) on conflict do nothing;
 return true;
end$$;
create function private.whatseli_clear_chat(p_thread uuid)
returns bigint language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); changed bigint;
begin
 if uid is null then raise exception 'Autenticación requerida' using errcode='42501';end if;
 if p_thread is null then
  insert into private.whatseli_hidden_messages(user_id,kind,message_id)
  select uid,'eli',m.id from public.whatseli_messages m where m.user_id=uid on conflict do nothing;
 else
  if not exists(select 1 from public.whatseli_threads t where t.id=p_thread and (t.a=uid or t.b=uid)) then raise exception 'Conversación no disponible' using errcode='42501';end if;
  insert into private.whatseli_hidden_messages(user_id,kind,message_id)
  select uid,'dm',m.id from public.whatseli_direct_messages m where m.thread_id=p_thread on conflict do nothing;
 end if;
 get diagnostics changed=row_count;return changed;
end$$;
revoke all on function private.whatseli_delete_message(text,bigint,boolean),private.whatseli_clear_chat(uuid) from public,anon,authenticated;
grant execute on function private.whatseli_delete_message(text,bigint,boolean),private.whatseli_clear_chat(uuid) to authenticated;
create function public.whatseli_delete_message(p_kind text,p_id bigint,p_everyone boolean)
returns boolean language sql security invoker set search_path='' as $$select private.whatseli_delete_message(p_kind,p_id,p_everyone)$$;
create function public.whatseli_clear_chat(p_thread uuid)
returns bigint language sql security invoker set search_path='' as $$select private.whatseli_clear_chat(p_thread)$$;
revoke all on function public.whatseli_delete_message(text,bigint,boolean),public.whatseli_clear_chat(uuid) from public,anon,authenticated;
grant execute on function public.whatseli_delete_message(text,bigint,boolean),public.whatseli_clear_chat(uuid) to authenticated;