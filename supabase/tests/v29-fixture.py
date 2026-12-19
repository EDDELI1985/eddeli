# Render a single rollback-only SQL script for a disposable PostgreSQL instance.
# The V28 fixture substitutes the HTTP client with the local Club SQL function.
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
src = (root / 'tests/v28-isolated.sql').read_text().split('do $qa$')[0]
assert src.count('snapshot:=public.eli_booking_report_source(') == 1
assert (root / 'migrations/20261218200000_eli_v28_supervision.sql').read_text() in src
anchor = "    if current_setting('qa.club',true)='off'"
assert src.count(anchor) == 1
print(src.replace(anchor, """    perform set_config('http.curlopt_connecttimeout_ms','2000',true);
    perform set_config('http.curlopt_timeout_ms','5000',true);
    perform nextval('public.qa_calls');
    insert into public.qa_reads(ms) values(current_setting('http.curlopt_timeout_ms')::int);
""" + anchor))
print('create table public.qa_reads(ms int); create sequence public.qa_calls; create sequence public.qa_v29_hook;')
print((root / 'patches/eli_v28_monitor_club.sql').read_text())
# The offline bridge and synthetic identities change both pg_get_functiondef
# fingerprints. Relax just these two checks in the *fixture* copy of V28.1.
patch = (root / 'patches/eli_v281_agenda_diagnostics.sql').read_text()
patch, n = re.subn("if md5[(]src[)]<>'[a-f0-9]{32}' then", "if src is null then", patch)
assert n == 2
print(patch)
print((root / 'patches/eli_v29_anticipation.sql').read_text())
print("""do $spy$
declare f text:=pg_get_functiondef('private.eli_control_collect()'::regprocedure);
begin
  assert strpos(f,'v28_error_stage')>0;
  assert cardinality(string_to_array(f,'perform private.eli_v29_scan(snap,local_now);'))=2;
  execute replace(f,'perform private.eli_v29_scan(snap,local_now);',
    'perform nextval(''public.qa_v29_hook''); perform private.eli_v29_scan(snap,local_now);');
end $spy$;""")
print((root / 'tests/v29-isolated.sql').read_text())
