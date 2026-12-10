alter table eli_gift.requests
  add column sender text not null default '' check (char_length(sender) <= 64),
  add column dedication text not null default '' check (char_length(dedication) <= 120);

create function public.eli_gift_request(p_attempt uuid, p_holder text, p_design integer,
  p_amount numeric, p_sender text, p_dedication text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare req eli_gift.requests;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  if not (select enabled from eli_gift.settings) then raise exception 'Gift Card deshabilitada'; end if;
  if p_amount is null or p_amount::text in ('NaN','Infinity','-Infinity')
    or p_amount <> round(p_amount,2) then raise invalid_parameter_value; end if;
  if char_length(btrim(coalesce(p_sender,''))) not between 1 and 64
    or char_length(btrim(coalesce(p_dedication,''))) > 120 then raise invalid_parameter_value; end if;
  insert into eli_gift.requests(customer_id,attempt_id,holder,design,amount,sender,dedication)
    values(auth.uid(),p_attempt,btrim(p_holder),p_design,p_amount,btrim(p_sender),btrim(coalesce(p_dedication,'')))
    on conflict(customer_id,attempt_id) do nothing returning * into req;
  if not found then
    select * into strict req from eli_gift.requests where customer_id=auth.uid() and attempt_id=p_attempt;
    if (req.holder,req.design,req.amount,req.sender,req.dedication) is distinct from
       (btrim(p_holder),p_design,p_amount,btrim(p_sender),btrim(coalesce(p_dedication,''))) then
      raise exception 'La referencia de reintento ya corresponde a otra solicitud';
    end if;
  end if;
  return req.id;
end
$$;
revoke all on function public.eli_gift_request(uuid,text,integer,numeric,text,text) from public, anon, authenticated;
grant execute on function public.eli_gift_request(uuid,text,integer,numeric,text,text) to authenticated;

create or replace function public.eli_gift_my_cards()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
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
  if not eli_gift.is_operator() then raise insufficient_privilege; end if;
  select (to_jsonb(c)-'payment_ref') || jsonb_build_object(
    'holder',r.holder,'design',r.design,'sender',r.sender,'dedication',r.dedication)
    into details from eli_gift.cards c join eli_gift.requests r on r.id=c.request_id where c.qr=p_qr;
  if not found then raise exception 'No se encontró una tarjeta activada con ese QR'; end if;
  return details || jsonb_build_object('services',coalesce(
    (select jsonb_agg(to_jsonb(s) order by s.orden,s.id) from public.estudio_servicios s where s.precio>0), '[]'::jsonb));
end
$$;

create function eli_gift.redeem(p_qr uuid, p_service text, p_quote numeric, p_revision integer,
  p_operation uuid, p_custom boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare card eli_gift.cards; item public.estudio_servicios; entry eli_gift.consumptions;
begin
  if not eli_gift.is_operator() then raise insufficient_privilege; end if;
  if not (select enabled from eli_gift.settings) then raise exception 'Gift Card deshabilitada'; end if;
  if p_operation is null or p_quote is null or p_quote::text in ('NaN','Infinity','-Infinity')
     or p_quote <= 0 or p_quote <> round(p_quote,2) then raise exception 'Introduce un importe en CUP válido'; end if;
  select * into strict card from eli_gift.cards where qr=p_qr for update;
  select * into entry from eli_gift.consumptions where operation_id=p_operation;
  if found then
    if (entry.request_id,entry.service_id,entry.amount,entry.revision-1)
      is distinct from (card.request_id,p_service,p_quote,p_revision)
      then raise exception 'La operación ya corresponde a otro consumo'; end if;
    return to_jsonb(entry);
  end if;
  if card.blocked_at is not null then raise exception 'Tarjeta bloqueada'; end if;
  if p_revision is distinct from card.revision then raise exception 'El saldo cambió. Vuelve a consultar la tarjeta'; end if;
  if card.balance = 0 then raise exception 'Tarjeta con saldo agotado'; end if;
  if p_quote > card.balance then raise exception 'Saldo insuficiente'; end if;
  select * into item from public.estudio_servicios where id=p_service and precio>0 for share;
  if not found then raise exception 'Selecciona un servicio disponible'; end if;
  if not p_custom and item.precio is distinct from p_quote then
    raise exception 'El precio cambió. Vuelve a consultar el catálogo';
  end if;
  update eli_gift.cards set balance=balance-p_quote,revision=revision+1 where request_id=card.request_id returning * into card;
  insert into eli_gift.consumptions(operation_id,request_id,actor,service_id,service_name,amount,balance_after,revision)
    values(p_operation,card.request_id,auth.uid(),item.id,item.servicio,p_quote,card.balance,card.revision)
    returning * into entry;
  return to_jsonb(entry);
end
$$;
revoke all on function eli_gift.redeem(uuid,text,numeric,integer,uuid,boolean) from public, anon, authenticated;

create or replace function eli_gift.eli_gift_consume(
 p_qr uuid,p_service text,p_quote numeric,p_revision integer,p_operation uuid)
returns jsonb language sql security definer set search_path = '' as $$
 select eli_gift.redeem(p_qr,p_service,p_quote,p_revision,p_operation,false)
$$;

create function public.eli_gift_charge(
 p_qr uuid,p_service text,p_quote numeric,p_revision integer,p_operation uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not eli_gift.is_operator() then raise insufficient_privilege; end if;
  return eli_gift.redeem(p_qr,p_service,p_quote,p_revision,p_operation,true);
end
$$;
revoke all on function public.eli_gift_charge(uuid,text,numeric,integer,uuid) from public, anon, authenticated;
grant execute on function public.eli_gift_charge(uuid,text,numeric,integer,uuid) to authenticated;
