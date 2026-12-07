create table private.eli_marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  revision integer not null default 1,
  audience text not null check (audience in ('studio','club')),
  body text not null check (length(btrim(body)) between 1 and 2000),
  image text check (length(image) <= 800000 and image ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'),
  scheduled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_by uuid,
  approved_at timestamptz,
  released_at timestamptz
);
create table private.eli_marketing_events (
  id bigint generated always as identity primary key,
  campaign_id uuid not null references private.eli_marketing_campaigns,
  revision integer not null,
  actor text not null,
  action text not null,
  occurred_at timestamptz not null default clock_timestamp()
);
create index on private.eli_marketing_events (campaign_id, id desc);
create index on private.eli_marketing_campaigns (updated_at desc, id desc);
create table private.eli_marketing_ai_quota (requested_at timestamptz not null default now());
alter table private.eli_marketing_campaigns enable row level security;
alter table private.eli_marketing_events enable row level security;
alter table private.eli_marketing_ai_quota enable row level security;
revoke all on private.eli_marketing_campaigns, private.eli_marketing_events, private.eli_marketing_ai_quota from public, anon, authenticated;

create function private.eli_marketing_actor()
returns text language sql stable security definer set search_path = '' as $$
  select case when private.eli_control_is_owner() then 'Dairovis'
    when private.whatseli_can_manage_agenda() and exists (
      select 1 from auth.users u where u.id = auth.uid()
        and lower(u.email) = 'eliannealmenares9@gmail.com' and u.email_confirmed_at is not null
    ) then 'Elianne' end
$$;
revoke all on function private.eli_marketing_actor() from public, anon, authenticated;

create function private.eli_marketing(p_action text, p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor_name text := private.eli_marketing_actor();
  c private.eli_marketing_campaigns%rowtype;
  target_id uuid;
  expected_revision integer;
  local_day date;
  publish_time timestamptz;
  event_name text;
begin
  if actor_name is null then raise insufficient_privilege; end if;
  if p_action = 'access' then return to_jsonb(actor_name); end if;
  if p_action = 'list' then
    return (select coalesce(jsonb_agg(to_jsonb(row_data) order by row_data.updated_at desc, row_data.id desc), '[]')
      from (select id, revision, audience, left(body, 95) as excerpt, scheduled_at, updated_at, approved_at, released_at
        from private.eli_marketing_campaigns
        order by updated_at desc, id desc limit 25 offset greatest(0, least(100000, coalesce((p_input->>'offset')::integer, 0)))) row_data);
  end if;
  if p_action = 'availability' then
    local_day := (p_input->>'date')::date;
    if local_day is null or local_day not between (now() at time zone 'America/Havana')::date
      and (now() at time zone 'America/Havana')::date + 30 then
      raise exception 'Elige una fecha de los próximos 30 días.' using errcode = '22023';
    end if;
    return (select jsonb_build_object('date', local_day, 'checked_at', clock_timestamp(),
      'slots', coalesce(jsonb_agg(to_char(slot, 'HH24:MI') order by slot), '[]'))
      from generate_series(local_day::timestamp + interval '9 hours', local_day::timestamp + interval '17 hours', interval '1 hour') slot
      where extract(isodow from local_day) <> 1 and slot at time zone 'America/Havana' > now()
      and not exists (select 1 from public.estudio_reservas r where r.fecha = local_day and r.hora = slot::time)
      and not exists (select 1 from private.whatseli_club_requests r
        where r.requested_date = local_day and r.requested_time = slot::time and r.eli_reservation_id is null));
  end if;
  if p_action = 'ai_quota' then
    perform pg_advisory_xact_lock(hashtextextended('private.eli_marketing_ai_quota', 0));
    delete from private.eli_marketing_ai_quota where requested_at < now() - interval '24 hours';
    if (select count(*) from private.eli_marketing_ai_quota) >= 24
       or (select count(*) from private.eli_marketing_ai_quota where requested_at > now() - interval '1 minute') >= 3 then
      return 'false';
    end if;
    insert into private.eli_marketing_ai_quota default values;
    return 'true';
  end if;

  target_id := (p_input->>'id')::uuid;
  expected_revision := (p_input->>'revision')::integer;
  if p_action = 'save' and p_input->>'schedule' is not null then
    publish_time := (p_input->>'schedule')::timestamp at time zone 'America/Havana';
    if publish_time <= now() then raise exception 'Elige una fecha y hora futuras o déjala vacía.' using errcode = '22023'; end if;
  end if;
  if p_action = 'save' and expected_revision is null then
    if target_id is null then raise exception 'Falta el identificador de campaña.' using errcode = '22023'; end if;
    insert into private.eli_marketing_campaigns(id,audience,body,image,scheduled_at)
      values(target_id, p_input->>'audience', btrim(p_input->>'body'), p_input->>'image', publish_time)
      on conflict (id) do nothing returning * into c;
    if not found then
      select * into c from private.eli_marketing_campaigns where id = target_id;
      if c.revision <> 1 or c.body is distinct from btrim(p_input->>'body')
        or c.audience is distinct from p_input->>'audience' or c.image is distinct from p_input->>'image'
        or c.scheduled_at is distinct from publish_time then
        raise exception 'La campaña cambió. Vuelve a abrirla.' using errcode = '40001';
      end if;
      return to_jsonb(c) - 'approved_by';
    end if;
    event_name := 'created';
  else
    select * into c from private.eli_marketing_campaigns where id = target_id for update;
    if not found then raise exception 'Campaña no encontrada.' using errcode = '22023'; end if;
    if p_action = 'load' then
      return (to_jsonb(c) - 'approved_by') || jsonb_build_object('events', (
        select coalesce(jsonb_agg(to_jsonb(e) order by e.id desc), '[]')
        from (select id, revision, actor, action, occurred_at from private.eli_marketing_events
              where campaign_id = c.id order by id desc limit 50) e));
    end if;
    if c.revision is distinct from expected_revision then
      raise exception 'La campaña cambió. Vuelve a abrirla.' using errcode = '40001';
    end if;
    case p_action
      when 'save' then
        if c.released_at is not null then raise exception 'Crea otra campaña para cambiar el contenido compartido.' using errcode = '22023'; end if;
        update private.eli_marketing_campaigns
          set audience = p_input->>'audience', body = btrim(p_input->>'body'), image = p_input->>'image',
              scheduled_at = publish_time, revision = revision + 1, updated_at = clock_timestamp(),
              approved_by = null, approved_at = null where id = c.id returning * into c;
        event_name := 'edited';
      when 'approve' then
        if c.approved_at is not null then return to_jsonb(c) - 'approved_by'; end if;
        update private.eli_marketing_campaigns set approved_by = auth.uid(), approved_at = clock_timestamp(),
          updated_at = clock_timestamp() where id = c.id returning * into c;
        event_name := 'approved';
      when 'prepare' then
        if c.approved_at is null or c.scheduled_at > now() then
          raise exception 'La campaña debe estar aprobada y llegar a la hora programada.' using errcode = '22023';
        end if;
        if c.released_at is not null then return to_jsonb(c) - 'approved_by'; end if;
        update private.eli_marketing_campaigns set released_at = clock_timestamp(),
          updated_at = clock_timestamp() where id = c.id returning * into c;
        event_name := 'prepared';
      when 'handoff', 'sent_manual' then
        if c.released_at is null then raise insufficient_privilege; end if;
        if exists (select 1 from private.eli_marketing_events where campaign_id = c.id and action = p_action) then
          return to_jsonb(c) - 'approved_by';
        end if;
        update private.eli_marketing_campaigns set updated_at = clock_timestamp() where id = c.id returning * into c;
        event_name := p_action;
      else raise exception 'Acción desconocida.' using errcode = '22023';
    end case;
  end if;
  insert into private.eli_marketing_events(campaign_id, revision, actor, action)
    values (c.id, c.revision, actor_name, event_name);
  return to_jsonb(c) - 'approved_by';
end
$$;
revoke all on function private.eli_marketing(text,jsonb) from public, anon, authenticated;
grant execute on function private.eli_marketing(text,jsonb) to authenticated;
create function public.eli_marketing(p_action text,p_input jsonb default '{}')
returns jsonb language sql security invoker set search_path = '' as $$
  select private.eli_marketing(p_action,p_input)
$$;
revoke all on function public.eli_marketing(text,jsonb) from public, anon, authenticated;
grant execute on function public.eli_marketing(text,jsonb) to authenticated;
