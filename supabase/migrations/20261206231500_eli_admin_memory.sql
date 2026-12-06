create table private.eli_admin_memory (
 owner_id uuid not null references auth.users(id),
 request_id uuid not null,
 note text not null check (char_length(note) between 1 and 700),
 created_at timestamptz not null default now(),
 primary key(owner_id,request_id)
);
alter table private.eli_admin_memory enable row level security;
revoke all on private.eli_admin_memory from public, anon, authenticated;
create function public.eli_memory_save(p_request uuid,p_note text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 insert into private.eli_admin_memory(owner_id,request_id,note) values(auth.uid(),p_request,btrim(p_note)) on conflict do nothing;
 return true;
end $$;
create function public.eli_memory_recent() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 return coalesce((select jsonb_agg(note order by created_at desc,request_id) from
 (select note,created_at,request_id from private.eli_admin_memory where owner_id=auth.uid() order by created_at desc,request_id limit 3) m),'[]'::jsonb);
end $$;
revoke all on function public.eli_memory_save(uuid,text),public.eli_memory_recent() from public,anon,authenticated;
grant execute on function public.eli_memory_save(uuid,text),public.eli_memory_recent() to authenticated;