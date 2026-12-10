set local lock_timeout = '3s';

-- Guest retries are independent of signed-in cards, including cards whose
-- owners later delete their accounts.
alter table eli_gift.free_cards add column guest boolean not null default false;
create unique index eli_gift_free_cards_guest_attempt
  on eli_gift.free_cards(attempt_id) where guest;

create or replace function public.eli_gift_create_card(
  p_attempt uuid, p_holder text, p_sender text, p_dedication text, p_design integer, p_amount numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  customer uuid := auth.uid();
  is_guest boolean := customer is null;
  card eli_gift.free_cards;
  holder_name text := btrim(p_holder);
  sender_name text := coalesce(nullif(btrim(p_sender), ''), 'Anónimo');
  message text := btrim(coalesce(p_dedication, ''));
begin
  if (select enabled from eli_gift.settings where singleton) is not true then
    raise exception 'La creación de tarjetas está temporalmente deshabilitada';
  end if;
  if p_amount is null or p_amount::text in ('NaN','Infinity','-Infinity')
    or p_amount <= 0 or p_amount >= 10000000000 or p_amount <> round(p_amount,2) then
    raise exception 'Escribe un importe válido en CUP';
  end if;
  if p_attempt is null or p_design is null or p_design not between 1 and 6
    or holder_name is null or char_length(holder_name) not between 1 and 80
    or char_length(sender_name) > 64 or char_length(message) > 120 then
    raise exception 'Revisa los nombres, la dedicatoria y el modelo';
  end if;
  if is_guest and p_attempt::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception 'La referencia de reintento no es válida';
  end if;

  -- Insert only the unpaid card. Existing salon payment and balance RPCs
  -- remain separate and keep their original grants.
  if p_amount >= 1500 then
    insert into eli_gift.free_cards(customer_id, guest, attempt_id, holder, sender, dedication, design, amount)
      values(customer, is_guest, p_attempt, holder_name, sender_name, message, p_design, p_amount)
      on conflict do nothing returning * into card;
  end if;
  if card.qr is null then
    if is_guest then
      select * into card from eli_gift.free_cards where guest and attempt_id = p_attempt;
    else
      select * into card from eli_gift.free_cards where customer_id = customer and attempt_id = p_attempt;
    end if;
    if not found then
      if p_amount < 1500 then raise exception 'Importe mínimo: 1.500 CUP'; end if;
      raise no_data_found;
    end if;
    if (card.holder,card.sender,card.dedication,card.design,card.amount) is distinct from
       (holder_name,sender_name,message,p_design,p_amount) then
      raise exception 'La referencia de reintento ya corresponde a otra tarjeta';
    end if;
  end if;
  return jsonb_build_object(
    'qr',card.qr,'holder',holder_name,'sender',sender_name,'dedication',message,'design',p_design,'amount',p_amount
  );
end
$$;

revoke all on function public.eli_gift_create_card(uuid,text,text,text,integer,numeric) from public;
grant execute on function public.eli_gift_create_card(uuid,text,text,text,integer,numeric) to anon, authenticated;
