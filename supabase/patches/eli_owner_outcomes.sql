-- Owner-only read projection over existing monitor measurements. No new jobs.
create function public.eli_owner_outcomes() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o uuid:=auth.uid(); d date:=(now() at time zone 'America/Havana')::date;
begin
 if o is null or private.eli_control_is_owner() is not true then raise insufficient_privilege; end if;
 return jsonb_build_object('day',d,'closed',(now() at time zone 'America/Havana')::time>=time '20:00',
  'days',coalesce((select jsonb_agg(jsonb_build_object('date',day,'value',reserved) order by day)
   from private.eli_v29_days where owner_id=o and day between d-56 and d-1
   and extract(isodow from day)<>1 and captured>=time '20:00' and captured<time '21:00'),'[]'::jsonb),
  'slots',coalesce((select jsonb_agg(jsonb_build_object('date',day,'filled',case
   when jsonb_typeof(result->'occupied_at_cutoff')='boolean' then result->'occupied_at_cutoff' end) order by day)
   from private.eli_v29_decisions where owner_id=o and kind='slots' and day between d-56 and d-1
   and result is not null),'[]'::jsonb));
end $$;
revoke all on function public.eli_owner_outcomes() from public,anon,authenticated;
grant execute on function public.eli_owner_outcomes() to authenticated;
notify pgrst,'reload schema';
