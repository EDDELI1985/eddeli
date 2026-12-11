-- Extend the authenticated server-to-server booking feed for the owner chat. No phone numbers are returned.
create function public.eli_booking_report_source(p_from date, p_to date, p_bridge_key text, p_owner_details boolean)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  bridge_key text;
  result jsonb;
begin
  select decrypted_secret into bridge_key from vault.decrypted_secrets
  where name = 'eli_booking_report_bridge';
  if bridge_key is null or p_bridge_key is null or length(p_bridge_key) <> 64
     or extensions.digest(p_bridge_key,'sha256') <> extensions.digest(bridge_key,'sha256') then
    raise insufficient_privilege;
  end if;
  if p_from is null or p_to is null or p_to - p_from not between 0 and 3 then
    raise invalid_parameter_value;
  end if;

  with bookings as (
    select b.id, b.requested_date as booking_day, b.requested_time as booking_time,
      b.price::numeric * 0.95 as expected,
      case when
        (exists (select 1 from club.booking_stamp_approvals a where a.booking_id=b.id)
         or (not exists (select 1 from club.qr_stamp_scans s where s.booking_id=b.id)
             and exists (select 1 from club.visits v where v.reference='ebs-'||replace(b.id::text,'-',''))))
      then 'done' else 'booked' end as state, 'club'::text as source,
      case when p_owner_details then b.name end as customer, split_part(b.service,'|',2) as service
    from club.public_booking_requests b where b.requested_date between p_from and p_to
    union all
    select w.id, w.appointment_date, w.appointment_time, null::numeric,
      case w.status when 'accepted' then 'booked' when 'rejected' then 'rejected' else 'requested' end,
      'whatsapp',null::text,null::text
    from public.eli_whatsapp_appointment_intake w where w.appointment_date between p_from and p_to
  )
  select jsonb_build_object('version',1,'from',p_from,'to',p_to,
    'bookings',coalesce((select jsonb_agg(to_jsonb(s)) from bookings s),'[]'::jsonb),
    'undated_today',(select count(*) from club.appointment_requests a
      where (a.created_at at time zone 'America/Havana')::date=p_from
      and not exists(select 1 from club.public_booking_requests b where b.id=a.id))) ||
    case when p_owner_details then jsonb_build_object(
    'created',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'day',
       (b.created_at at time zone 'America/Havana')::date))
       from club.public_booking_requests b
       where b.created_at >= p_from::timestamp at time zone 'America/Havana'
         and b.created_at < (p_to+1)::timestamp at time zone 'America/Havana'),'[]'::jsonb),
    'membership',jsonb_build_object(
       'members',(select count(*) from club.members),
       'active',(select count(*) from club.members where membership_state='active'),
       'visits',(select count(*) from club.visits),
       'scans',(select count(*) from club.qr_stamp_scans),
       'benefits_used',(select count(*) from club.visits where redeemed_reward is not null and redeemed_reward::text not in ('','false','none'))),
    'detail_version',1) else '{}'::jsonb end
  into result;
  return result;
end;
$$;
revoke all on function public.eli_booking_report_source(date,date,text,boolean) from public, anon, authenticated;
grant execute on function public.eli_booking_report_source(date,date,text,boolean) to service_role;

create or replace function public.eli_booking_report_source(p_from date, p_to date, p_bridge_key text)
returns jsonb language sql stable set search_path = '' as $$
  select public.eli_booking_report_source(p_from,p_to,p_bridge_key,false)
$$;
revoke all on function public.eli_booking_report_source(date,date,text) from public,anon,authenticated;
grant execute on function public.eli_booking_report_source(date,date,text) to service_role;
