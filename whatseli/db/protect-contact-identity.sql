create function private.whatseli_protect_contact_identity()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and current_user in ('authenticated','anon') then
  if new.user_id is distinct from old.user_id or new.phone is distinct from old.phone then
   raise exception 'El identificador y número de la cuenta están protegidos. Solicita un cambio al equipo autorizado.' using errcode='42501';
  end if;
 end if;
 new.updated_at:=now();
 return new;
end$$;
revoke all on function private.whatseli_protect_contact_identity() from public,anon,authenticated;
create trigger whatseli_contact_identity_guard before insert or update on public.whatseli_contacts
 for each row execute function private.whatseli_protect_contact_identity();