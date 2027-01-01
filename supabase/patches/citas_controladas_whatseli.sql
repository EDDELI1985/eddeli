-- Pilot only. Apply in the same transaction as eli_booking_chat.sql.
revoke execute on function public.eli_cita_estudio(uuid,text) from authenticated,anon,public;
create table private.eli_cita_piloto(
 id uuid primary key default gen_random_uuid(), nombre text unique not null,
 prueba text not null default replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),
 hasta timestamptz not null default now()+interval '24 hours'
);
alter table private.eli_cita_piloto enable row level security;
revoke all on private.eli_cita_piloto from public,anon,authenticated;
insert into private.eli_cita_piloto(nombre) values ('AlbaQA'),('BelaQA'),('ClaraQA');
alter table private.eli_cita add constraint eli_cita_solo_piloto foreign key(booking) references private.eli_cita_piloto(id);
create function public.eli_cita_piloto() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or auth.uid() is distinct from private.eli_owner_id() or private.eli_control_is_owner() is not true
 then raise exception 'Acceso denegado' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'nombre',p.nombre,'prueba',p.prueba) order by p.nombre)
 from private.eli_cita_piloto p where hasta>now() and not exists(select 1 from private.eli_cita c where c.booking=p.id)),'[]'::jsonb);
end $$;
revoke all on function public.eli_cita_piloto() from public,anon,authenticated;
grant execute on function public.eli_cita_piloto() to authenticated;
notify pgrst,'reload schema';
