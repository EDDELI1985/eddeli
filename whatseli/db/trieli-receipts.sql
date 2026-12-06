alter table public.whatseli_direct_messages add column delivered_at timestamptz, add column read_at timestamptz;
alter table public.whatseli_direct_messages add constraint whatseli_receipt_order check(read_at is null or (delivered_at is not null and read_at>=delivered_at));
grant select(delivered_at,read_at) on public.whatseli_direct_messages to authenticated;
create function private.whatseli_ack_messages(p_ids bigint[],p_read boolean default false)
returns integer language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); changed integer;
begin
 if uid is null then raise exception 'Autenticación requerida' using errcode='42501';end if;
 if p_ids is null or cardinality(p_ids)>150 or p_read is null then raise exception 'Solicitud inválida' using errcode='22023';end if;
 update public.whatseli_direct_messages m
 set delivered_at=coalesce(m.delivered_at,now()),
 read_at=case when p_read then coalesce(m.read_at,now()) else m.read_at end
 from public.whatseli_threads t
 where m.id=any(p_ids) and m.thread_id=t.id and m.sender_id<>uid
 and ((t.a=uid and t.b=m.sender_id) or (t.b=uid and t.a=m.sender_id))
 and (m.delivered_at is null or (p_read and m.read_at is null));
 get diagnostics changed=row_count;
 return changed;
end$$;
revoke all on function private.whatseli_ack_messages(bigint[],boolean) from public,anon,authenticated;
grant execute on function private.whatseli_ack_messages(bigint[],boolean) to authenticated;
create function public.whatseli_ack_messages(p_ids bigint[],p_read boolean default false)
returns integer language sql security invoker set search_path='' as $$select private.whatseli_ack_messages(p_ids,p_read)$$;
revoke all on function public.whatseli_ack_messages(bigint[],boolean) from public,anon,authenticated;
grant execute on function public.whatseli_ack_messages(bigint[],boolean) to authenticated;