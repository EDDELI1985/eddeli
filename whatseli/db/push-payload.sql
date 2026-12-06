alter table private.whatseli_push_devices add column if not exists p256dh text,add column if not exists auth_secret text;
create function public.whatseli_push_register_v2(p_user uuid,p_session uuid,p_endpoint text,p_p256dh text,p_auth text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_-]{87}$' or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'Invalid subscription keys';end if;
 if not private.whatseli_push_session_active(p_user,p_session) then return false;end if;
 if not public.whatseli_push_register(p_user,p_session,p_endpoint) then return false;end if;
 update private.whatseli_push_devices set p256dh=p_p256dh,auth_secret=p_auth where endpoint=p_endpoint and user_id=p_user and session_id=p_session;
 return found;
end$$;
create function public.whatseli_push_claim_v2()
returns table(endpoint text,user_id uuid,session_id uuid,pending bigint,p256dh text,auth_secret text) language sql security invoker set search_path='' as $$
 with ready as (select d.endpoint from private.whatseli_push_devices d where d.pending>d.delivered and d.next_attempt<=now() and d.updated_at>now()-interval '90 days' and private.whatseli_push_session_active(d.user_id,d.session_id) order by d.next_attempt limit 20 for update skip locked)
 update private.whatseli_push_devices d set next_attempt=now()+interval '2 minutes' from ready r where d.endpoint=r.endpoint returning d.endpoint,d.user_id,d.session_id,d.pending,d.p256dh,d.auth_secret
$$;
revoke all on function public.whatseli_push_register_v2(uuid,uuid,text,text,text),public.whatseli_push_claim_v2() from public,anon,authenticated;
grant execute on function public.whatseli_push_register_v2(uuid,uuid,text,text,text),public.whatseli_push_claim_v2() to service_role;