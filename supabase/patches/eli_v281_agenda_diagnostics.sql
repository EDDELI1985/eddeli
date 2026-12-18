-- Diagnostic logging only. Both existing invoker functions retain their ACL and search_path.
-- Require the exact V28.1 sources. Do not call the monitor or any HTTP provider here.
do $diagnostics$
declare
  capture constant text := $capture$declare
      d_state text; d_msg text; d_detail text; d_context text;
      raw_field text; safe_fields text[] := array[]::text[]; frames text[];
      diagnostic jsonb;
    begin
      get stacked diagnostics d_state = returned_sqlstate, d_msg = message_text,
        d_detail = pg_exception_detail, d_context = pg_exception_context;
      -- Only known technical messages may pass verbatim. Never log response
      -- bodies, SQL statements, query arguments, arbitrary values or headers.
      foreach raw_field in array array[d_msg,d_detail] loop
        safe_fields:=array_append(safe_fields, case
          when nullif(raw_field,'') is null then null
          when raw_field ~* '^(Operation|Connection|Resolving|SSL connection|Proxy CONNECT|Connection establishment) timed out( after [0-9]{1,6} (milliseconds|ms))?( with [0-9]{1,7}( out of [0-9]{1,7})? bytes received)?$'
            or raw_field ~* '^(Timeout was reached|Timeout reached|Connection timed out|Connection refused|Connection reset by peer|Empty reply from server|Server returned nothing \(no headers, no data\)|Failure when receiving data from the peer|Could not connect to server|Could not resolve hostname|SSL connect error|SSL connection timeout|Recv failure: Connection reset by peer|Send failure: Broken pipe|HTTP/2 stream [0-9]{1,5} was not closed cleanly: (INTERNAL_ERROR|CANCEL|PROTOCOL_ERROR) \(err [0-9]{1,3}\)|query returned no rows|query returned more than one row|invalid input syntax for type json|The input string ended unexpectedly\.|canceling statement due to statement timeout)$'
            or raw_field ~ '^La fuente de citas del Club (respondió con HTTP ([0-9]{3}|<NULL>)|devolvió una respuesta incompleta|no devolvió datos de creación o membresía)$'
            then raw_field
          when raw_field like 'Could not resolve host:%' then 'Could not resolve host: [redacted]'
          when raw_field like 'Failed to connect to %' then 'Failed to connect to [redacted]' ||
            coalesce(substring(raw_field from ' after [0-9]{1,6} ms: (?:Timeout was reached|Connection refused|Could not connect to server)$'),'')
          when raw_field like 'SSL certificate problem:%' then 'SSL certificate problem: [redacted]'
          when raw_field like 'permission denied for %' then 'permission denied for [redacted]'
          else '[redacted]' end);
      end loop;
      select array_agg(frame order by pos) into frames
      from regexp_split_to_table(d_context,E'\n') with ordinality as stack(frame,pos)
      where frame ~ '^PL/pgSQL function (private\.)?(eli_control_collect\(\)|eli_booking_evidence\(date,date,timestamp without time zone,boolean\)) line [0-9]{1,5} at (SQL statement|assignment|RAISE|PERFORM|IF|RETURN|EXECUTE|FOR over SELECT rows|block entry|statement block)$';
      diagnostic:=jsonb_build_object('stage',v28_error_stage,'sqlstate',d_state,
        'message',safe_fields[1],'detail',safe_fields[2],
        'context',coalesce(frames,array['[redacted]']));
      raise log 'ELI agenda v28.1 %',diagnostic;
    exception when others then
      raise log 'ELI agenda v28.1 stage=% sqlstate=% diagnostic unavailable',v28_error_stage,d_state;
    end;$capture$;
  src text;
begin
  src:=pg_get_functiondef('private.eli_control_collect()'::regprocedure);
  if md5(src)<>'424d621009fb29e7c5b2d43d325ef7a8' then raise exception 'Unexpected V28.1 baseline for eli_control_collect'; end if;
  src:=replace(src,$a$declare
  probe record;$a$,$b$declare
  v28_error_stage text := 'monitor.scope';
  probe record;$b$);
  src:=replace(src,$a$     snap:=private.eli_booking_evidence($a$,$b$     v28_error_stage:='monitor.call_eli_booking_evidence';
     snap:=private.eli_booking_evidence($b$);
  src:=replace(src,$a$     perform set_config('http.curlopt_timeout_ms',nullif(prior_ms,''),true);$a$,$b$     v28_error_stage:='monitor.restore_timeout';
     perform set_config('http.curlopt_timeout_ms',nullif(prior_ms,''),true);$b$);
  src:=replace(src,$a$     perform set_config('eli.v28_monitor',prior_flag,true);$a$,$b$     v28_error_stage:='monitor.restore_flag';
     perform set_config('eli.v28_monitor',prior_flag,true);$b$);
  src:=replace(src,$a$   if snap->'club_verified'=$a$,$b$   v28_error_stage:='monitor.read_day';
   if snap->'club_verified'=$b$);
  src:=replace(src,$a$  exception when others then snap:=jsonb_build_object('club_verified',false,'sqlstate',sqlstate); end;$a$,$b$  exception when others then
    snap:=jsonb_build_object('club_verified',false,'sqlstate',sqlstate);
    $b$ || capture || $b$
  end;$b$);
  execute src;
  src:=pg_get_functiondef('private.eli_booking_evidence(date,date,timestamp without time zone,boolean)'::regprocedure);
  if md5(src)<>'1515d105a1a2e6410cf64cb79e04100e' then raise exception 'Unexpected V28.1 baseline for eli_booking_evidence'; end if;
  src:=replace(src,$a$declare
  bridge_key text;$a$,$b$declare
  v28_error_stage text := 'club.bridge_key';
  bridge_key text;$b$);
  src:=replace(src,$a$    select decrypted_secret into strict gateway_key$a$,$b$    v28_error_stage:='club.gateway_key';
    select decrypted_secret into strict gateway_key$b$);
  src:=replace(src,$a$    perform set_config('http.curlopt_connecttimeout_ms'$a$,$b$    v28_error_stage:='club.connect_option';
    perform set_config('http.curlopt_connecttimeout_ms'$b$);
  src:=replace(src,$a$    perform set_config('http.curlopt_timeout_ms'$a$,$b$    v28_error_stage:='club.request_option';
    perform set_config('http.curlopt_timeout_ms'$b$);
  src:=replace(src,$a$    select * into response from eli_booking_http.http(($a$,$b$    v28_error_stage:='club.http';
    select * into response from eli_booking_http.http(($b$);
  src:=replace(src,$a$    if response.status is distinct from 200 then$a$,$b$    v28_error_stage:='club.http_status';
    if response.status is distinct from 200 then$b$);
  src:=replace(src,$a$    snapshot := response.content::jsonb;$a$,$b$    v28_error_stage:='club.parse_json';
    snapshot := response.content::jsonb;$b$);
  src:=replace(src,$a$    if (snapshot->>'version') is distinct from '1'$a$,$b$    v28_error_stage:='club.validate_envelope';
    if (snapshot->>'version') is distinct from '1'$b$);
  src:=replace(src,$a$    if p_owner_details and ((snapshot->>'detail_version')$a$,$b$    v28_error_stage:='club.validate_details';
    if p_owner_details and ((snapshot->>'detail_version')$b$);
  src:=replace(src,$a$    raise log 'ELI booking evidence: Club connection unavailable (SQLSTATE %)',sqlstate;$a$,$b$    if current_setting('eli.v28_monitor',true)='on' then
      $b$ || capture || $b$
    else
      raise log 'ELI booking evidence: Club connection unavailable (SQLSTATE %)',sqlstate;
    end if;$b$);
  execute src;
end $diagnostics$;
