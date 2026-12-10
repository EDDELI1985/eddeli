-- Use the same authorization as the existing salon payment operation.
-- Gift Card management and payment confirmation keep their existing authorization.
create function public.eli_gift_can_manage()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(eli_gift.is_operator(), false)
$$;
revoke all on function public.eli_gift_can_manage() from public, anon, authenticated;
grant execute on function public.eli_gift_can_manage() to authenticated;

create or replace function public.eli_gift_lookup(p_qr uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare details jsonb;
begin
  if not private.whatseli_can_manage_agenda() then raise insufficient_privilege; end if;
  select case when eli_gift.is_operator() then
    (to_jsonb(c)-'payment_ref') || jsonb_build_object(
      'holder',r.holder,'design',r.design,'sender',r.sender,'dedication',r.dedication)
  else
    jsonb_build_object('balance',c.balance,'revision',c.revision,'blocked_at',c.blocked_at)
  end into details
  from eli_gift.cards c join eli_gift.requests r on r.id=c.request_id where c.qr=p_qr;
  if not found then raise exception 'No se encontró una tarjeta activada con ese QR'; end if;

  return details || jsonb_build_object('services',coalesce(
    (select jsonb_agg(jsonb_build_object('id',s.id,'servicio',s.servicio,'precio',s.precio) order by s.orden,s.id)
       from public.estudio_servicios s where s.precio>0), '[]'::jsonb));
end
$$;

create or replace function eli_gift.redeem(p_qr uuid, p_service text, p_quote numeric, p_revision integer,
  p_operation uuid, p_custom boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare card eli_gift.cards; item public.estudio_servicios; entry eli_gift.consumptions;
begin
  if p_custom then
    if not private.whatseli_can_manage_agenda() then raise insufficient_privilege; end if;
  elsif not eli_gift.is_operator() then
    raise insufficient_privilege;
  end if;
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
create or replace function public.eli_gift_charge(
 p_qr uuid,p_service text,p_quote numeric,p_revision integer,p_operation uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare receipt jsonb;
begin
  if not private.whatseli_can_manage_agenda() then raise insufficient_privilege; end if;
  receipt := eli_gift.redeem(p_qr,p_service,p_quote,p_revision,p_operation,true);
  if eli_gift.is_operator() then return receipt; end if;
  return jsonb_build_object('balance_after',receipt->'balance_after');
end
$$;
