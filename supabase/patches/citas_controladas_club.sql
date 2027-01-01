-- Pilot only. Install in same transaction as eli_booking_chat_club.sql.
-- Real bookings remain ineligible. Only three synthetic booking identities.
revoke all on function public.club_eli_chat_ticket(uuid,text,text,text,boolean) from public,anon,authenticated;
create table club.eli_cita_piloto(
 id uuid primary key, nombre text unique not null, prueba_hash bytea not null, hasta timestamptz not null,
 fecha date, hora time, registrado timestamptz
);
alter table club.eli_cita_piloto enable row level security;
revoke all on club.eli_cita_piloto from public,anon,authenticated;
create function public.club_eli_prueba_registrar(p_id uuid,p_proof text,p_date date,p_time time,p_service text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r club.eli_cita_piloto;
begin
 if p_date is null or p_time is null or p_service is distinct from 'unas|Semipermanente uñas cortas' or
 p_date < (now() at time zone 'America/Havana')::date or extract(isodow from p_date)=1 or
 p_time not in ('09:00','10:00','11:00') then return null; end if;
 update club.eli_cita_piloto set fecha=p_date,hora=p_time,registrado=coalesce(registrado,now())
 where id=p_id and prueba_hash=sha256(convert_to(p_proof,'UTF8')) and hasta>now()
 and (registrado is null or (fecha=p_date and hora=p_time)) returning * into r;
 if not found then return null; end if;
 return jsonb_build_object('code','PRUEBA-'||r.nombre,'price',350,'discount',17.5,'total',332.5,'registered',true);
end $$;
create function public.club_eli_prueba_ticket(p_id uuid,p_ticket text,p_proof text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r club.eli_cita_piloto; h bytea; info jsonb;
begin
 if p_ticket is null or p_ticket !~ '^[a-f0-9]{64}$' then return false; end if;
 select * into r from club.eli_cita_piloto where id=p_id and hasta>now()
  and registrado>now()-interval '30 minutes' and prueba_hash=sha256(convert_to(p_proof,'UTF8'));
 if not found then return false; end if;
 h:=sha256(convert_to(p_ticket,'UTF8'));
 info:=jsonb_build_object('name',r.nombre,'service','Semipermanente uñas cortas · PRUEBA',
  'slot',to_char(r.fecha+r.hora,'DD/MM/YYYY HH24:MI'),'total',332.50);
 delete from club.eli_chat_tickets where until_at<now();
 insert into club.eli_chat_tickets values(h,'club',r.id,info,now()+interval '10 minutes') on conflict do nothing;
 return exists(select 1 from club.eli_chat_tickets where ticket=h and booking=r.id and until_at>now());
end $$;
revoke all on function public.club_eli_prueba_registrar(uuid,text,date,time,text),public.club_eli_prueba_ticket(uuid,text,text) from public,anon,authenticated;
grant execute on function public.club_eli_prueba_registrar(uuid,text,date,time,text),public.club_eli_prueba_ticket(uuid,text,text) to anon;
notify pgrst,'reload schema';
