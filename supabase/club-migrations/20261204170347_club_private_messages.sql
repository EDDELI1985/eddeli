create table public.club_dm_keys (
  user_id uuid primary key references public.club_community_profiles(id) on delete cascade,
  public_key text not null check (public_key ~ '^[A-Za-z0-9+/]{87}=$')
);
create table public.club_dm_backups (
  user_id uuid primary key references public.club_dm_keys(user_id) on delete cascade,
  sealed_key text not null check (char_length(sealed_key) between 64 and 1024 and sealed_key ~ '^[A-Za-z0-9+/=]+$'),
  nonce text not null check (nonce ~ '^[A-Za-z0-9+/]{16}$')
);
create table public.club_dm_threads (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references public.club_community_profiles(id) on delete cascade,
  recipient uuid not null references public.club_community_profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  last_position bigint not null default 0,
  requester_read bigint not null default 0,
  recipient_read bigint not null default 0,
  updated_at timestamptz not null default now(),
  check (requester <> recipient)
);
create unique index club_dm_pair on public.club_dm_threads (least(requester, recipient), greatest(requester, recipient));
create index club_dm_requester on public.club_dm_threads (requester, updated_at desc);
create index club_dm_recipient on public.club_dm_threads (recipient, updated_at desc);
create table public.club_dm_messages (
  thread_id uuid not null references public.club_dm_threads(id) on delete cascade,
  position bigint not null,
  id uuid not null,
  sender uuid not null,
  ciphertext text not null check (char_length(ciphertext) between 24 and 10800 and ciphertext ~ '^[A-Za-z0-9+/=]+$'),
  nonce text not null check (nonce ~ '^[A-Za-z0-9+/]{16}$'),
  created_at timestamptz not null default now(),
  primary key (thread_id, position),
  unique (thread_id, id)
);

alter table public.club_dm_keys enable row level security;
alter table public.club_dm_backups enable row level security;
alter table public.club_dm_threads enable row level security;
alter table public.club_dm_messages enable row level security;
revoke all on public.club_dm_keys, public.club_dm_backups, public.club_dm_threads, public.club_dm_messages from public, anon, authenticated;
grant select on public.club_dm_keys, public.club_dm_backups, public.club_dm_threads, public.club_dm_messages to authenticated;

create policy club_dm_keys_read on public.club_dm_keys for select to authenticated using (true);
create policy club_dm_backups_read on public.club_dm_backups for select to authenticated using (user_id = (select auth.uid()));
create policy club_dm_threads_read on public.club_dm_threads for select to authenticated using ((select auth.uid()) in (requester, recipient));
create policy club_dm_messages_read on public.club_dm_messages for select to authenticated using (
  exists (select 1 from public.club_dm_threads t where t.id = club_dm_messages.thread_id)
);

create function public.club_dm_activate(p_actor uuid, p_public_key text, p_sealed_key text, p_nonce text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is distinct from p_actor or p_actor is null then
    raise exception 'dm_session' using errcode = '42501';
  end if;
  insert into public.club_dm_keys(user_id, public_key) values (p_actor, p_public_key);
  insert into public.club_dm_backups(user_id, sealed_key, nonce) values (p_actor, p_sealed_key, p_nonce);
end;
$$;

create function public.club_dm_open(p_actor uuid, p_peer uuid)
returns public.club_dm_threads language plpgsql security definer set search_path = '' as $$
declare
  thread public.club_dm_threads;
begin
  if auth.uid() is distinct from p_actor or p_actor is null or p_peer is null or p_peer = p_actor then
    raise exception 'dm_session' using errcode = '42501';
  end if;
  select * into thread from public.club_dm_threads
    where least(requester, recipient) = least(p_actor, p_peer)
      and greatest(requester, recipient) = greatest(p_actor, p_peer);
  if found then return thread; end if;
  if not exists (select 1 from public.club_community_follows where follower_id = p_actor and followed_id = p_peer) then
    raise exception 'dm_follow' using errcode = '42501';
  end if;
  if not exists (select 1 from public.club_dm_keys where user_id = p_actor) then
    raise exception 'dm_activate' using errcode = '42501';
  end if;
  insert into public.club_dm_threads(requester, recipient) values (p_actor, p_peer) on conflict do nothing returning * into thread;
  if not found then
    select * into thread from public.club_dm_threads
      where least(requester, recipient) = least(p_actor, p_peer)
        and greatest(requester, recipient) = greatest(p_actor, p_peer);
  end if;
  return thread;
end;
$$;

create function public.club_dm_decide(p_actor uuid, p_thread uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is distinct from p_actor or p_actor is null or p_accept is null then
    raise exception 'dm_session' using errcode = '42501';
  end if;
  if p_accept and not exists (select 1 from public.club_dm_keys where user_id = p_actor) then
    raise exception 'dm_activate' using errcode = '42501';
  end if;
  update public.club_dm_threads set status = case when p_accept then 'accepted' else 'declined' end, updated_at = now()
    where id = p_thread and recipient = p_actor and status = 'pending';
  if not found then
    raise exception 'dm_request' using errcode = '42501';
  end if;
end;
$$;

create function public.club_dm_send(p_actor uuid, p_thread uuid, p_id uuid, p_ciphertext text, p_nonce text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  thread public.club_dm_threads;
begin
  if auth.uid() is distinct from p_actor or p_actor is null then
    raise exception 'dm_session' using errcode = '42501';
  end if;
  select * into thread from public.club_dm_threads where id = p_thread and p_actor in (requester, recipient) for update;
  if not found then raise exception 'dm_session' using errcode = '42501'; end if;
  if exists (select 1 from public.club_dm_messages where thread_id = p_thread and id = p_id and sender = p_actor) then return; end if;
  if thread.status <> 'accepted' and not (
    thread.status = 'pending' and p_actor = thread.requester and thread.last_position = 0
    and exists (select 1 from public.club_community_follows where follower_id = p_actor and followed_id = thread.recipient)
  ) then raise exception 'dm_request' using errcode = '42501'; end if;
  if (select count(*) from public.club_dm_keys where user_id in (thread.requester, thread.recipient)) <> 2 then
    raise exception 'dm_activate' using errcode = '42501';
  end if;
  insert into public.club_dm_messages(thread_id, position, id, sender, ciphertext, nonce)
    values (p_thread, thread.last_position + 1, p_id, p_actor, p_ciphertext, p_nonce);
  update public.club_dm_threads set last_position = thread.last_position + 1, updated_at = now() where id = p_thread;
end;
$$;

create function public.club_dm_read(p_actor uuid, p_thread uuid, p_position bigint)
returns void language sql security definer set search_path = '' as $$
  update public.club_dm_threads
    set requester_read = case when requester = p_actor then greatest(requester_read, least(last_position, p_position)) else requester_read end,
        recipient_read = case when recipient = p_actor then greatest(recipient_read, least(last_position, p_position)) else recipient_read end
    where id = p_thread and p_actor = auth.uid() and p_actor in (requester, recipient) and p_position >= 0;
$$;

create function public.club_dm_inbox(p_limit integer default 40, p_before timestamptz default null, p_before_id uuid default null)
returns table (id uuid, requester uuid, recipient uuid, status text, last_position bigint, updated_at timestamptz, unread bigint)
language sql stable security invoker set search_path = '' as $$
  select t.id, t.requester, t.recipient, t.status, t.last_position, t.updated_at,
    greatest(case when t.status = 'pending' and t.recipient = (select auth.uid()) then 1 else 0 end,
      (select count(*) from public.club_dm_messages m
       where m.thread_id = t.id and m.sender <> (select auth.uid())
         and m.position > case when t.requester = (select auth.uid()) then t.requester_read else t.recipient_read end))
  from public.club_dm_threads t
  where t.status <> 'declined' and (select auth.uid()) in (t.requester, t.recipient)
    and (p_before is null or (t.updated_at, t.id) < (p_before, p_before_id))
  order by t.updated_at desc, t.id desc
  limit least(100, greatest(1, p_limit));
$$;

create function public.club_dm_unread()
returns bigint language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(greatest(case when t.status = 'pending' and t.recipient = (select auth.uid()) then 1 else 0 end,
    (select count(*) from public.club_dm_messages m
     where m.thread_id = t.id and m.sender <> (select auth.uid())
       and m.position > case when t.requester = (select auth.uid()) then t.requester_read else t.recipient_read end))), 0)::bigint
  from public.club_dm_threads t
  where t.status <> 'declined' and (select auth.uid()) in (t.requester, t.recipient);
$$;

revoke all on function public.club_dm_activate(uuid,text,text,text), public.club_dm_open(uuid,uuid),
  public.club_dm_decide(uuid,uuid,boolean), public.club_dm_send(uuid,uuid,uuid,text,text),
  public.club_dm_read(uuid,uuid,bigint), public.club_dm_inbox(integer,timestamptz,uuid), public.club_dm_unread()
  from public, anon, authenticated;
grant execute on function public.club_dm_activate(uuid,text,text,text), public.club_dm_open(uuid,uuid),
  public.club_dm_decide(uuid,uuid,boolean), public.club_dm_send(uuid,uuid,uuid,text,text),
  public.club_dm_read(uuid,uuid,bigint), public.club_dm_inbox(integer,timestamptz,uuid), public.club_dm_unread() to authenticated;
