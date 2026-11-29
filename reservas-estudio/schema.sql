begin;

create table public.estudio_servicios (
  id text primary key,
  categoria text not null,
  servicio text not null,
  precio numeric(10,2) not null check (precio > 0),
  orden integer not null unique
);
alter table public.estudio_servicios enable row level security;
revoke all on public.estudio_servicios from anon, authenticated;
grant select on public.estudio_servicios to anon, authenticated;
create policy estudio_catalogo on public.estudio_servicios for select to anon, authenticated using (true);

insert into public.estudio_servicios (id, categoria, servicio, precio, orden) values
  ('unas-1', '💅 Uñas', 'Semipermanente uñas cortas', 350, 0),
  ('unas-2', '💅 Uñas', 'Semipermanente uñas largas', 500, 1),
  ('unas-3', '💅 Uñas', 'Semipermanente en pies', 500, 2),
  ('unas-4', '💅 Uñas', 'Pedicura + Gelish', 800, 3),
  ('unas-5', '💅 Uñas', 'Acrílicas #1 al #3', 1500, 4),
  ('unas-6', '💅 Uñas', 'Acrílicas #4 al #6', 1800, 5),
  ('unas-7', '💅 Uñas', 'Acrílicas #7 al #9', 2000, 6),
  ('unas-8', '💅 Uñas', 'Acrílicas XXL', 2500, 7),
  ('unas-9', '💅 Uñas', 'Acripie', 1000, 8),
  ('pestanas-1', '👁️ Pestañas', 'Lifting', 2800, 100),
  ('pestanas-2', '👁️ Pestañas', 'Retiro', 600, 101),
  ('pestanas-3', '👁️ Pestañas', 'Efecto Clásico', 2000, 102),
  ('pestanas-4', '👁️ Pestañas', 'Efecto Rímel', 3000, 103),
  ('pestanas-5', '👁️ Pestañas', 'Efecto 2D', 3600, 104),
  ('pestanas-6', '👁️ Pestañas', 'Efecto 3D', 4000, 105),
  ('pestanas-7', '👁️ Pestañas', 'Efecto 4D', 4600, 106),
  ('pestanas-8', '👁️ Pestañas', 'Efecto 5D', 5000, 107),
  ('pestanas-9', '👁️ Pestañas', 'Wispy', 4800, 108),
  ('cejas-1', '✨ Cejas', 'Laminado de Cejas', 2000, 200),
  ('cejas-2', '✨ Cejas', 'Tinte Henna', 1800, 201),
  ('cejas-3', '✨ Cejas', 'Laminado + Tinte', 3800, 202),
  ('cejas-4', '✨ Cejas', 'Perfilación con Cera', 600, 203),
  ('cejas-5', '✨ Cejas', 'Perfilación sin Cera', 300, 204),
  ('depilacion-1', '🌸 Depilación', 'Axila Femenina', 500, 300),
  ('depilacion-2', '🌸 Depilación', 'Axila Masculina', 700, 301),
  ('depilacion-3', '🌸 Depilación', 'Bozo y Barbilla', 500, 302),
  ('depilacion-4', '🌸 Depilación', 'Bozo y Barbilla Masculina', 1000, 303),
  ('decoraciones-1', '🎨 Decoraciones', 'Ojo de Gato', 500, 400),
  ('decoraciones-2', '🎨 Decoraciones', 'Cromado', 500, 401),
  ('decoraciones-3', '🎨 Decoraciones', 'Gel de Construcción', 250, 402),
  ('decoraciones-4', '🎨 Decoraciones', 'Relieve', 250, 403),
  ('decoraciones-5', '🎨 Decoraciones', 'Flores y Piedrería', 300, 404),
  ('cabello-1', '💇 Cabello', 'Lavado, Secado y Planchado', 800, 500),
  ('cabello-2', '💇 Cabello', 'Solo Planchado', 200, 501),
  ('cabello-3', '💇 Cabello', 'Lavado', 200, 502),
  ('podologia-1', '🦶 Podología', 'Servicio Completo', 700, 600),
  ('facial-1', '🧖 Facial', 'Limpieza facial', 1000, 700);

create table public.estudio_reservas (
  id uuid primary key,
  titular uuid not null default auth.uid() references auth.users(id),
  servicio_id text not null references public.estudio_servicios(id),
  nombre text not null check (char_length(btrim(nombre)) between 2 and 100),
  telefono text not null check (telefono ~ '^[+0-9 ()-]{7,24}$' and char_length(regexp_replace(telefono, '[^0-9]', '', 'g')) between 7 and 15),
  fecha date not null check (extract(isodow from fecha) between 2 and 7),
  hora time not null check (hora between '09:00' and '17:00' and extract(minute from hora) = 0 and extract(second from hora) = 0),
  categoria text not null,
  servicio text not null,
  precio numeric(10,2) not null,
  descuento numeric(10,2) generated always as (round(precio * .05, 2)) stored,
  total numeric(10,2) generated always as (precio - round(precio * .05, 2)) stored,
  creado_en timestamptz not null default now(),
  unique (fecha, hora)
);
create index estudio_reservas_titular_idx on public.estudio_reservas(titular);
alter table public.estudio_reservas enable row level security;
revoke all on public.estudio_reservas from anon, authenticated;
grant select on public.estudio_reservas to authenticated;
grant insert (id, servicio_id, nombre, telefono, fecha, hora) on public.estudio_reservas to authenticated;
create policy estudio_reservar on public.estudio_reservas for insert to authenticated
  with check (titular = (select auth.uid()));
create policy estudio_ver_reserva on public.estudio_reservas for select to authenticated
  using (titular = (select auth.uid()) or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin' and p.approval_status = 'approved'
  ));

create function public.estudio_preparar_reserva() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if (new.fecha + new.hora) at time zone 'America/Havana' <= now() then
    raise exception 'Selecciona un horario futuro.' using errcode = '22023';
  end if;
  select s.categoria, s.servicio, s.precio into new.categoria, new.servicio, new.precio
    from public.estudio_servicios s where s.id = new.servicio_id;
  if not found then
    raise exception 'El servicio no está disponible.' using errcode = '22023';
  end if;
  new.nombre := btrim(new.nombre);
  new.telefono := btrim(new.telefono);
  return new;
end;
$$;

revoke execute on function public.estudio_preparar_reserva() from public;
create trigger estudio_preparar_reserva before insert on public.estudio_reservas
  for each row execute function public.estudio_preparar_reserva();

commit;
