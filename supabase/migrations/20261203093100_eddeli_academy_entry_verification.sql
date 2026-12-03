begin;
create table club_academy_private.verified_entry (
  student uuid primary key references auth.users(id) on delete cascade,
  club_member bigint not null check (club_member>0),
  verified_at timestamptz not null default now()
);
alter table club_academy_private.verified_entry enable row level security;
revoke all on club_academy_private.verified_entry from public,anon,authenticated;

create function public.club_academy_record_entry(p_payload text,p_signature text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  payload jsonb;
  student_id uuid;
begin
  if p_payload is null or length(p_payload)>1024 then raise exception 'Acceso restringido.'; end if;
  payload:=p_payload::jsonb;
  if payload->>'purpose' is distinct from 'academy-entry' then raise exception 'Acceso restringido.'; end if;
  if public.club_academy_status(p_payload,p_signature)='not_registered' then return false; end if;
  select l.student into student_id
  from club_academy_private.member_link l join auth.users u on u.id=l.student
  join public.profiles p on p.id=u.id
  where l.club_member=(payload->>'member')::bigint and p.role='student'
    and lower(u.email)=lower(payload->>'email')
    and p.full_name=payload->>'name'
    and regexp_replace(coalesce(p.phone,''),'[^0-9]','','g')=regexp_replace(payload->>'phone','[^0-9]','','g');
  if student_id is null then return false; end if;
  insert into club_academy_private.verified_entry(student,club_member) values(student_id,(payload->>'member')::bigint)
  on conflict(student) do update set verified_at=now() where verified_entry.club_member=excluded.club_member;
  return found;
end $$;
revoke all on function public.club_academy_record_entry(text,text) from public,anon,authenticated;
grant execute on function public.club_academy_record_entry(text,text) to anon;

create function club_academy_private.require_verified_entry()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role<>'student' or new.approval_status<>'approved' then return new; end if;
  if tg_op='UPDATE' and old.role='student' and old.approval_status='approved' then return new; end if;
  if not exists(select from club_academy_private.verified_entry v where v.student=new.id) then
    raise exception 'La estudiante debe completar su perfil del Club con foto, solicitar una cita y verificar su inscripción desde el Club.';
  end if;
  return new;
end $$;
revoke all on function club_academy_private.require_verified_entry() from public,anon,authenticated;
create trigger require_club_academy_entry before insert or update of role,approval_status on public.profiles
for each row execute function club_academy_private.require_verified_entry();
commit;
