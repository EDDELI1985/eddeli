alter table public.club_dm_backups
  add column password_salt text check (password_salt ~ '^[A-Za-z0-9+/]{22}==$');

create function public.club_dm_activate_device(p_actor uuid, p_public_key text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_actor is null or auth.uid() is distinct from p_actor then
    raise exception 'dm_session' using errcode = '42501';
  end if;
  insert into public.club_dm_keys(user_id, public_key) values (p_actor, p_public_key)
    on conflict (user_id) do nothing;
end;
$$;

create function public.club_dm_password_backup(p_actor uuid, p_public_key text, p_sealed_key text, p_nonce text, p_salt text, p_previous_nonce text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_actor is null or auth.uid() is distinct from p_actor or p_salt is null or not exists (
    select 1 from public.club_dm_keys where user_id = p_actor and public_key = p_public_key
  ) then raise exception 'dm_session' using errcode = '42501'; end if;

  insert into public.club_dm_backups(user_id, sealed_key, nonce, password_salt)
    values (p_actor, p_sealed_key, p_nonce, p_salt)
    on conflict (user_id) do update set sealed_key = excluded.sealed_key, nonce = excluded.nonce, password_salt = excluded.password_salt
    where public.club_dm_backups.nonce = p_previous_nonce;
  if not found then raise exception 'dm_backup_changed'; end if;
end;
$$;

revoke all on function public.club_dm_activate_device(uuid,text), public.club_dm_password_backup(uuid,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.club_dm_activate_device(uuid,text), public.club_dm_password_backup(uuid,text,text,text,text,text)
  to authenticated;
