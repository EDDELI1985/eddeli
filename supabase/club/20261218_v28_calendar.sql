-- Club ELI only. No backfill. RLS without client policies.
create table club.eli_cancel_history(
 event_id uuid primary key default gen_random_uuid(),
 booking_id uuid not null, appointment_day date, appointment_time time,
 observed_at timestamptz not null default clock_timestamp()
);
alter table club.eli_cancel_history enable row level security;
revoke all on club.eli_cancel_history from public,anon,authenticated;
create index eli_cancel_day on club.eli_cancel_history(appointment_day);
create index eli_cancel_when on club.eli_cancel_history(observed_at);
create function club.eli_v28_cancel() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into club.eli_cancel_history(booking_id,appointment_day,appointment_time)
 values(old.id,old.requested_date,old.requested_time);
 return old;
end $$;
revoke all on function club.eli_v28_cancel() from public,anon,authenticated;
create trigger eli_v28_cancel after delete on club.public_booking_requests for each row execute function club.eli_v28_cancel();

create table club.eli_calendar_version(version integer primary key,activated_at timestamptz not null);
alter table club.eli_calendar_version enable row level security;
revoke all on club.eli_calendar_version from public,anon,authenticated;
insert into club.eli_calendar_version values(28,clock_timestamp());

CREATE OR REPLACE FUNCTION public.eli_booking_report_source(p_from date, p_to date, p_bridge_key text, p_owner_details boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  bridge_key text;
  result jsonb;
  v28_since timestamptz := (select activated_at from club.eli_calendar_version where version=28);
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
    'detail_version',1,
    'calendar_version',28,
    'calendar_since',v28_since,
    'available',(select jsonb_object_agg((p_from+i)::text,public.club_available_booking_times(p_from+i))
       from generate_series(0,p_to-p_from) i),
    'cancelled',coalesce((select jsonb_agg(jsonb_build_object('id',h.booking_id,'day',h.appointment_day,
        'recorded',(h.observed_at at time zone 'America/Havana')::date))
      from club.eli_cancel_history h where h.appointment_day between p_from and p_to or
      (h.observed_at>=p_from::timestamp at time zone 'America/Havana' and
       h.observed_at<(p_to+1)::timestamp at time zone 'America/Havana')),'[]'::jsonb)) else '{}'::jsonb end
  into result;
  return result;
end;
$function$;
