set local lock_timeout = '3s';

create table private.eli_gift_notice_outbox (
  card_qr uuid primary key references eli_gift.free_cards(qr) on delete cascade,
  next_attempt timestamptz not null default now()
);
alter table private.eli_gift_notice_outbox enable row level security;
revoke all on private.eli_gift_notice_outbox from public, anon, authenticated;
create index eli_gift_notice_outbox_due
  on private.eli_gift_notice_outbox(next_attempt, card_qr);

create function private.eli_deliver_gift_notice(p_card_qr uuid)
returns void
language plpgsql
set search_path = ''
set lock_timeout = '400ms'
as $$
declare
  owner_id uuid := private.eli_owner_id();
  event_key text := 'gift-card-created:' || p_card_qr;
  notice_body text;
begin
  perform 1 from private.eli_gift_notice_outbox
    where card_qr = p_card_qr for update;
  if not found then return; end if;

  if owner_id is null or not exists (
    select 1 from public.whatseli_contacts where user_id = owner_id
  ) then
    update private.eli_gift_notice_outbox
      set next_attempt = now() + interval '1 minute' where card_qr = p_card_qr;
    return;
  end if;

  select format(
    E'Nueva ELI Gift Card registrada\nCreada por: %s\nDestinatario: %s\nImporte: %s CUP\nModelo: %s\nReferencia: %s\nFecha y hora: %s (Cuba)\nPago: no confirmado. Tarjeta creada sin saldo disponible.',
    coalesce(
      nullif(btrim(regexp_replace(p.full_name, '[[:space:][:cntrl:]]+', ' ', 'g')), ''),
      nullif(btrim(regexp_replace(c.display_name, '[[:space:][:cntrl:]]+', ' ', 'g')), ''),
      'Sin nombre de perfil (remitente indicado: ' ||
        btrim(regexp_replace(g.sender, '[[:space:][:cntrl:]]+', ' ', 'g')) || ')'
    ),
    btrim(regexp_replace(g.holder, '[[:space:][:cntrl:]]+', ' ', 'g')),
    translate(to_char(g.amount, 'FM9,999,999,990.00'), ',.', '.,'),
    (array['Rosa fucsia', 'Violeta', 'Turquesa', 'Azul intenso', 'Dorado', 'Morado VIP'])[g.design],
    g.qr,
    to_char(g.created_at at time zone 'America/Havana', 'DD/MM/YYYY HH24:MI:SS')
  ) into strict notice_body
  from eli_gift.free_cards g
  left join public.profiles p on p.id = g.customer_id
  left join public.whatseli_contacts c on c.user_id = g.customer_id
  where g.qr = p_card_qr;

  -- The existing ELI insert queues a push for the administrator's registered devices.
  perform private.eli_send_private_notice(event_key, notice_body);
  if exists (
    select 1 from public.whatseli_messages
    where user_id = owner_id and sender = 'eli'
      and request_id = md5('eli-private-notice:' || owner_id || ':' || event_key)::uuid
  ) then
    delete from private.eli_gift_notice_outbox where card_qr = p_card_qr;
  end if;
exception when others then
  -- Roll back this delivery attempt and keep the committed event for the retry job.
  update private.eli_gift_notice_outbox
    set next_attempt = now() + interval '1 minute' where card_qr = p_card_qr;
  raise warning 'ELI Gift Card notice will retry (SQLSTATE %)', sqlstate;
end
$$;

create function private.eli_queue_gift_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.eli_gift_notice_outbox(card_qr)
    values (new.qr) on conflict (card_qr) do nothing;
  perform private.eli_deliver_gift_notice(new.qr);
  return new;
end
$$;

create function private.eli_retry_gift_notices()
returns void
language plpgsql
set search_path = ''
as $$
declare
  pending_card uuid;
begin
  for pending_card in
    select card_qr from private.eli_gift_notice_outbox
    where next_attempt <= now()
    order by next_attempt, card_qr
    limit 25 for update skip locked
  loop
    perform private.eli_deliver_gift_notice(pending_card);
  end loop;
end
$$;

revoke all on function private.eli_queue_gift_notice(), private.eli_deliver_gift_notice(uuid),
  private.eli_retry_gift_notices() from public, anon, authenticated;

create trigger eli_gift_card_private_notice
  after insert on eli_gift.free_cards
  for each row execute function private.eli_queue_gift_notice();

select cron.schedule('eli-gift-card-private-notices', '* * * * *',
  'select private.eli_retry_gift_notices()');
