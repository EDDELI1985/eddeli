-- V28 / b91b14f5. EDDELI only. Apply as a single transaction after approval.
-- Keep the same authenticated Club bridge, day in Havana and one request per run.
-- The two observed cycles exhausted 5 s. A monitor has a 15 min interval;
-- allow a bounded 12 s total only in its scope. Keep the 2 s connect limit.
DO $v28$
DECLARE
  src text := pg_get_functiondef('private.eli_booking_evidence(date,date,timestamp without time zone,boolean)'::regprocedure);
  monitor text := pg_get_functiondef('private.eli_control_collect()'::regprocedure);
  old_line constant text := $old$perform set_config('http.curlopt_timeout_ms','5000',true);$old$;
  new_line constant text := $new$perform set_config('http.curlopt_timeout_ms',
      case when current_setting('eli.v28_monitor',true) = 'on' then '12000' else '5000' end,true);$new$;
BEGIN
  IF cardinality(string_to_array(src,old_line)) <> 2
     OR cardinality(string_to_array(monitor,'private.eli_booking_evidence(')) <> 2
     OR strpos(monitor,'perform private.eli_v28_scan(snap)') = 0 THEN
    RAISE EXCEPTION 'Unexpected V28 baseline or patch already applied';
  END IF;
  EXECUTE replace(src,old_line,new_line);
  -- Both settings revert when the monitor returns, including on an exception.
  ALTER FUNCTION private.eli_control_collect() SET eli.v28_monitor TO 'on';
  ALTER FUNCTION private.eli_control_collect() SET http.curlopt_timeout_ms TO '12000';
END
$v28$;
