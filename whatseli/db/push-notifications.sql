create extension if not exists pg_net with schema extensions;
create table private.whatseli_push_config(singleton boolean primary key default true check(singleton),public_key text,private_key text);
insert into private.whatseli_push_config(singleton) values(true);
alter table private.whatseli_push_config enable row level security;
revoke all on private.whatseli_push_config from public,anon,authenticated;
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'whatseli_push_dispatch_20261206');
create table private.whatseli_push_devices(
 endpoint text primary key check(length(endpoint) between 40 and 2048),
 user_id uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null,
 updated_at timestamptz not null default now(),
 pending bigint not null default 0,
 delivered bigint not null default 0,
 next_attempt timestamptz not null default now(),
 failures integer not null default 0,
 last_sent timestamptz
);
create index whatseli_push_devices_user_idx on private.whatseli_push_devices(user_id);
alter table private.whatseli_push_devices enable row level security;
revoke all on private.whatseli_push_devices from public,anon,authenticated;
grant select,insert,update,delete on private.whatseli_push_devices to service_role;
grant select,update on private.whatseli_push_config to service_role;
create function public.whatseli_push_keys(p_public text,p_private text)
returns table(public_key text,private_key text) language plpgsql security invoker set search_path='' as $$
begin
 update private.whatseli_push_config c set public_key=p_public,private_key=p_private where singleton and c.public_key is null;
 return query select c.public_key,c.private_key from private.whatseli_push_config c where singleton;
end$$;
create function private.whatseli_push_dispatch_allowed(p_secret text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from vault.decrypted_secrets where name='whatseli_push_dispatch_20261206' and decrypted_secret=p_secret)
$$;
revoke all on function private.whatseli_push_dispatch_allowed(text) from public,anon,authenticated;
grant execute on function private.whatseli_push_dispatch_allowed(text) to service_role;
create function public.whatseli_push_dispatch_allowed(p_secret text)
returns boolean language sql stable security invoker set search_path='' as $$select private.whatseli_push_dispatch_allowed(p_secret)$$;
create function public.whatseli_push_register(p_user uuid,p_session uuid,p_endpoint text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[^[:space:]]+$' or length(p_endpoint)>2048 then raise exception 'Unsupported push endpoint';end if;
 if not exists(select 1 from public.whatseli_contacts where user_id=p_user) then return false;end if;
 insert into private.whatseli_push_devices(endpoint,user_id,session_id,pending) values(p_endpoint,p_user,p_session,1)
 on conflict(endpoint) do update set user_id=excluded.user_id,session_id=excluded.session_id,updated_at=now(),pending=case when private.whatseli_push_devices.updated_at<now()-interval '1 minute' or private.whatseli_push_devices.user_id<>excluded.user_id then private.whatseli_push_devices.pending+1 else private.whatseli_push_devices.pending end,failures=0,next_attempt=now();
 return true;
end$$;
create function public.whatseli_push_remove(p_user uuid,p_endpoint text)
returns void language sql security invoker set search_path='' as $$delete from private.whatseli_push_devices where user_id=p_user and endpoint=p_endpoint$$;
create function private.whatseli_push_session_active(p_user uuid,p_session uuid)
returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_user)$$;
revoke all on function private.whatseli_push_session_active(uuid,uuid) from public,anon,authenticated;
grant execute on function private.whatseli_push_session_active(uuid,uuid) to service_role;
create function public.whatseli_push_claim()
returns table(endpoint text,user_id uuid,session_id uuid,pending bigint) language sql security invoker set search_path='' as $$
 with ready as (select d.endpoint from private.whatseli_push_devices d where d.pending>d.delivered and d.next_attempt<=now() and d.updated_at>now()-interval '90 days' and private.whatseli_push_session_active(d.user_id,d.session_id) order by d.next_attempt limit 20 for update skip locked)
 update private.whatseli_push_devices d set next_attempt=now()+interval '2 minutes' from ready r where d.endpoint=r.endpoint returning d.endpoint,d.user_id,d.session_id,d.pending
$$;
create function public.whatseli_push_finish(p_endpoint text,p_user uuid,p_session uuid,p_pending bigint,p_result text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_result='expired' then delete from private.whatseli_push_devices where endpoint=p_endpoint and user_id=p_user and session_id=p_session;
 elsif p_result='ok' then update private.whatseli_push_devices set delivered=greatest(delivered,p_pending),failures=0,next_attempt=now()+interval '15 seconds',last_sent=now() where endpoint=p_endpoint and user_id=p_user and session_id=p_session;
 else update private.whatseli_push_devices set failures=failures+1,next_attempt=now()+make_interval(mins=>least(60,2*(failures+1))) where endpoint=p_endpoint and user_id=p_user and session_id=p_session;end if;
end$$;
revoke all on function public.whatseli_push_keys(text,text),public.whatseli_push_dispatch_allowed(text),public.whatseli_push_register(uuid,uuid,text),public.whatseli_push_remove(uuid,text),public.whatseli_push_claim(),public.whatseli_push_finish(text,uuid,uuid,bigint,text) from public,anon,authenticated;
grant execute on function public.whatseli_push_keys(text,text),public.whatseli_push_dispatch_allowed(text),public.whatseli_push_register(uuid,uuid,text),public.whatseli_push_remove(uuid,text),public.whatseli_push_claim(),public.whatseli_push_finish(text,uuid,uuid,bigint,text) to service_role;
create function private.whatseli_queue_push() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin
 if tg_table_name='whatseli_messages' then
 if new.sender<>'eli' then return new;end if;
 recipient:=new.user_id;
 else
 select case when t.a=new.sender_id then t.b when t.b=new.sender_id then t.a end into recipient from public.whatseli_threads t where t.id=new.thread_id and not t.a_block and not t.b_block;
 end if;
 if recipient is not null then update private.whatseli_push_devices set pending=pending+1 where user_id=recipient and updated_at>now()-interval '90 days';end if;
 return new;
exception when others then raise warning 'WhatsEli push queue unavailable; message preserved';return new;
end$$;
revoke all on function private.whatseli_queue_push() from public,anon,authenticated;
create trigger whatseli_push_eli after insert on public.whatseli_messages for each row execute function private.whatseli_queue_push();
create trigger whatseli_push_dm after insert on public.whatseli_direct_messages for each row execute function private.whatseli_queue_push();
create function private.whatseli_push_tick() returns void language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from private.whatseli_push_devices d where d.pending>d.delivered and d.next_attempt<=now() and d.updated_at>now()-interval '90 days' and private.whatseli_push_session_active(d.user_id,d.session_id)) then
 perform net.http_post(url:='https://ywkqfmxtceyktovyzhbt.supabase.co/functions/v1/whatseli-push',headers:=jsonb_build_object('Content-Type','application/json','x-whatseli-dispatch',(select decrypted_secret from vault.decrypted_secrets where name='whatseli_push_dispatch_20261206')),body:='{"action":"dispatch"}'::jsonb,timeout_milliseconds:=10000);
 end if;
end$$;
revoke all on function private.whatseli_push_tick() from public,anon,authenticated;