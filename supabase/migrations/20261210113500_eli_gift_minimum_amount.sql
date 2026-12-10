-- Apply the minimum to new cards while allowing retries for cards issued earlier.
CREATE OR REPLACE FUNCTION public.eli_gift_create_card(p_attempt uuid, p_holder text, p_sender text, p_dedication text, p_design integer, p_amount numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    select customer,p_attempt,holder_name,sender_name,message,p_design,p_amount
    where p_amount >= 1500
    on conflict(customer_id,attempt_id) do nothing returning * into card;
  if not found then
    select * into card from eli_gift.free_cards where customer_id=customer and attempt_id=p_attempt;
    if not found then
      if p_amount < 1500 then raise exception 'Importe mínimo: 1.500 CUP'; end if;
      raise no_data_found;
    end if;
    if (card.holder,card.sender,card.dedication,card.design,card.amount) is distinct from
       (holder_name,sender_name,message,p_design,p_amount) then
      raise exception 'La referencia de reintento ya corresponde a otra tarjeta';
    end if;
  end if;
  return to_jsonb(card) - 'customer_id' - 'attempt_id' - 'created_at';
end
$function$
;
