create table eli_gift.free_cards (
  qr uuid primary key default gen_random_uuid(),
  customer_id uuid references auth.users(id) on delete set null,
  attempt_id uuid not null,
  holder text not null check (char_length(holder) between 1 and 80),
  sender text not null check (char_length(sender) between 1 and 64),
  dedication text not null default '' check (char_length(dedication) <= 120),
  design smallint not null check (design between 1 and 6),
  amount numeric(12,2) not null check (amount > 0 and amount::text <> 'NaN'),
  created_at timestamptz not null default now(),
  unique (customer_id, attempt_id)
);
alter table eli_gift.free_cards enable row level security;
revoke all on eli_gift.free_cards from public, anon, authenticated;

create function public.eli_gift_create_card(p_attempt uuid, p_holder text, p_sender text,
  p_dedication text, p_design integer, p_amount numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  customer uuid := auth.uid();
  card eli_gift.free_cards;
  holder_name text := btrim(p_holder);
  sender_name text := btrim(p_sender);
  message text := btrim(coalesce(p_dedication, ''));
begin
  if customer is null then raise insufficient_privilege; end if;
  if not (select enabled from eli_gift.settings where singleton) then
    raise exception 'La creación de tarjetas está temporalmente deshabilitada';
  end if;
  if p_amount is null or p_amount::text in ('NaN','Infinity','-Infinity')
    or p_amount <= 0 or p_amount >= 10000000000 or p_amount <> round(p_amount,2) then
    raise exception 'Escribe un importe válido en CUP';
  end if;
  if p_attempt is null or p_design is null or p_design not between 1 and 6
    or holder_name is null or char_length(holder_name) not between 1 and 80
    or sender_name is null or char_length(sender_name) not between 1 and 64
    or char_length(message) > 120 then
    raise exception 'Revisa los nombres, la dedicatoria y el modelo';
  end if;

  insert into eli_gift.free_cards(customer_id,attempt_id,holder,sender,dedication,design,amount)
    values(customer,p_attempt,holder_name,sender_name,message,p_design,p_amount)
    on conflict(customer_id,attempt_id) do nothing returning * into card;
  if not found then
    select * into strict card from eli_gift.free_cards where customer_id=customer and attempt_id=p_attempt;
    if (card.holder,card.sender,card.dedication,card.design,card.amount) is distinct from
       (holder_name,sender_name,message,p_design,p_amount) then
      raise exception 'La referencia de reintento ya corresponde a otra tarjeta';
    end if;
  end if;
  return to_jsonb(card) - 'customer_id' - 'attempt_id' - 'created_at';
end
$$;
revoke all on function public.eli_gift_create_card(uuid,text,text,text,integer,numeric) from public, anon, authenticated;
grant execute on function public.eli_gift_create_card(uuid,text,text,text,integer,numeric) to authenticated;

create or replace function public.eli_gift_my_cards()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce((
   select jsonb_agg(jsonb_build_object(
     'reference',f.qr,'holder',f.holder,'sender',f.sender,'dedication',f.dedication,
     'design',f.design,'amount',f.amount,'qr',f.qr,'state','free',
     'balance',null,'can_invite',false,'movements','[]'::jsonb
   ) order by f.created_at desc)
   from eli_gift.free_cards f where f.customer_id=auth.uid()
 ),'[]'::jsonb) || coalesce(jsonb_agg(jsonb_build_object(
   'reference',r.id,'holder',r.holder,'amount',r.amount,'balance',c.balance,
   'design',r.design,'sender',r.sender,'dedication',r.dedication,
   'qr',case when r.customer_id=auth.uid() and c.blocked_at is null then c.qr end,
   'can_invite',r.customer_id=auth.uid() and c.request_id is not null and c.blocked_at is null and a.recipient_id is null,
   'state',case when c.request_id is null then 'pending' when c.blocked_at is not null then 'blocked' else 'issued' end,
   'movements',coalesce((select jsonb_agg(jsonb_build_object('service',m.service_name,'amount',m.amount,'balance',m.balance_after,'date',m.created_at) order by m.revision)
     from eli_gift.consumptions m where m.request_id=r.id),'[]'::jsonb)
 ) order by r.created_at desc),'[]'::jsonb)
 from eli_gift.requests r left join eli_gift.cards c on c.request_id=r.id
 left join eli_gift.recipient_access a on a.request_id=r.id
 where r.customer_id=auth.uid() or a.recipient_id=auth.uid()
$$;

create or replace function public.eli_gift_lookup(p_qr uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare details jsonb;
begin
  if not private.whatseli_can_manage_agenda() then raise insufficient_privilege; end if;
  select jsonb_build_object('kind','free','reference',f.qr,'holder',f.holder,
    'sender',f.sender,'amount',f.amount)
    into details from eli_gift.free_cards f where f.qr=p_qr;
  if found then return details; end if;

  select case when eli_gift.is_operator() then
    (to_jsonb(c)-'payment_ref') || jsonb_build_object(
      'holder',r.holder,'design',r.design,'sender',r.sender,'dedication',r.dedication)
  else
    jsonb_build_object('balance',c.balance,'revision',c.revision,'blocked_at',c.blocked_at)
  end into details
  from eli_gift.cards c join eli_gift.requests r on r.id=c.request_id where c.qr=p_qr;
  if not found then raise exception 'No se encontró una ELI Gift Card con ese QR'; end if;

  return details || jsonb_build_object('services',coalesce(
    (select jsonb_agg(jsonb_build_object('id',s.id,'servicio',s.servicio,'precio',s.precio) order by s.orden,s.id)
       from public.estudio_servicios s where s.precio>0), '[]'::jsonb));
end
$$;

