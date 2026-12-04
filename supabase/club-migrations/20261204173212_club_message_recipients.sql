create or replace function public.club_dm_open(p_actor uuid, p_peer uuid)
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
  if not exists (select 1 from public.club_community_follows where follower_id = p_peer and followed_id = p_actor) then
    raise exception 'dm_recipient' using errcode = '42501';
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

create or replace function public.club_dm_send(p_actor uuid, p_thread uuid, p_id uuid, p_ciphertext text, p_nonce text)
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
    and exists (select 1 from public.club_community_follows where follower_id = thread.recipient and followed_id = p_actor)
  ) then raise exception 'dm_request' using errcode = '42501'; end if;
  if (select count(*) from public.club_dm_keys where user_id in (thread.requester, thread.recipient)) <> 2 then
    raise exception 'dm_activate' using errcode = '42501';
  end if;
  insert into public.club_dm_messages(thread_id, position, id, sender, ciphertext, nonce)
    values (p_thread, thread.last_position + 1, p_id, p_actor, p_ciphertext, p_nonce);
  update public.club_dm_threads set last_position = thread.last_position + 1, updated_at = now() where id = p_thread;
end;
$$;

create function public.club_dm_recipients(
  p_query text default '',
  p_after_name text default null,
  p_after_id uuid default null,
  p_limit integer default 8
)
returns table (id uuid, display_name text, avatar_path text, sort_name text)
language sql stable security invoker set search_path = '' as $$
  select person.id, person.display_name, person.avatar_path, lower(person.display_name)
  from public.club_community_follows f
  join public.club_community_profiles person on person.id = f.follower_id
  where f.followed_id = (select auth.uid())
    and strpos(lower(person.display_name), lower(left(btrim(coalesce(p_query, '')), 50))) > 0
    and (p_after_name is null or (lower(person.display_name), person.id) > (p_after_name, p_after_id))
  order by lower(person.display_name), person.id
  limit least(25, greatest(1, p_limit));
$$;

revoke all on function public.club_dm_recipients(text,text,uuid,integer) from public, anon, authenticated;
grant execute on function public.club_dm_recipients(text,text,uuid,integer) to authenticated;
