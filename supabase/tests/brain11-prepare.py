"""Assemble only the disposable local dependencies of the candidate. No API substitutes."""
from pathlib import Path
sql=Path("previous-ui/supabase/tests/eli-v27-ui-roles.sql").read_text()
print(sql[:sql.index("-- The UI's presence")]+sql[sql.index("grant select on public.whatseli_contacts"):])
print("""
grant all on public.whatseli_messages to service_role;
grant usage,select on all sequences in schema public to service_role;
create table private.eli_control_audit(id bigint generated always as identity primary key, actor uuid, happened_at timestamptz default now(), action text, request_id uuid);
create table private.eli_groq_quota(owner_id uuid primary key, observed_at timestamptz default now(), http_status integer, remaining_requests integer, remaining_tokens integer);
alter table private.eli_control_audit enable row level security;
alter table private.eli_groq_quota enable row level security;
revoke all on private.eli_control_audit,private.eli_groq_quota from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.eli_record_groq_quota(p_http integer,p_requests integer,p_tokens integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 insert into private.eli_groq_quota(owner_id,http_status,remaining_requests,remaining_tokens)
 values(auth.uid(),p_http,p_requests,p_tokens)
 on conflict(owner_id) do update set observed_at=now(),http_status=excluded.http_status,remaining_requests=excluded.remaining_requests,remaining_tokens=excluded.remaining_tokens;
end $function$;
revoke all on function public.eli_record_groq_quota(integer,integer,integer) from public,anon;
grant execute on function public.eli_record_groq_quota(integer,integer,integer) to authenticated;
""")
base=Path("supabase/migrations")
for version in ["20261206231500","20261206235000","20261218073244","20261218183000"]:
    print(next(base.glob(version+"_*")).read_text())
notice=Path("supabase/tests/v28-isolated.sql").read_text()
start=notice.index("CREATE OR REPLACE FUNCTION private.eli_send_private_notice(")
print(notice[start:notice.index("$function$;",start)+11])
print("revoke all on function private.eli_send_private_notice(text,text) from public, anon, authenticated;")
audit=next(base.glob("20261211201057_*")).read_text()
print(audit[audit.index("create or replace function public.eli_v21_audit"):])
print("revoke all on function public.eli_v21_audit(uuid,uuid,text) from public,anon,authenticated;grant execute on function public.eli_v21_audit(uuid,uuid,text) to service_role;")
print("select cron.unschedule('eli-v27-tasks'); notify pgrst, 'reload schema';")
# Reuse the pinned browser proxy, SDK and auth provisioning, but do not seed replies.
src=Path("previous-ui/supabase/tests/eli-v27-ui-roles.mjs").read_text()
src=src[:src.index("for (const fixture of")]
src=src[:src.index("    insert into public.whatseli_messages")]+src[src.index("  "+chr(96)+",\n  stdio:"):]
src=src.replace('ELI_V27_ENABLED: "true",','ELI_V27_ENABLED: "true", ELI_BRAIN_ENABLED: "true", WHATSELI_GROQ_API_KEY: qaKey, ELI_V27_WORKER_SECRET: workerSecret,')
src=src.replace('"--allow-net"', '"--allow-net=127.0.0.1,localhost,0.0.0.0:8000,api.groq.com:443,api.github.com:443,console.groq.com:443"')
src=src.replace('const deps =',"""import {createInterface} from 'node:readline';
const qaKey=process.env.ELI_QA_GROQ_KEY;
delete process.env.ELI_QA_GROQ_KEY;
assert.ok(qaKey);
const workerSecret=randomBytes(32).toString('hex');
const usage=[];
const deps =""")
src=src.replace('supabase/functions/whatseli-chat/index.ts','supabase/tests/brain11-transport.mjs')
src=src.replace('stdio: ["ignore", "inherit", "inherit"]','stdio: ["ignore", "pipe", "ignore"]')
src=src.replace('after(() => edge.kill());',"""after(() => edge.kill());
createInterface({input:edge.stdout}).on("line",line=>{
 if(line==="QA_OFFLINE")edge.emit("isolated");
 if(line.startsWith('QA_USAGE ')){usage.push(JSON.parse(line.slice(9)));console.log(line)}
});""")
Path("supabase/tests/brain11-run.mjs").write_text(src+Path("supabase/tests/brain11-checks.mjs").read_text())
