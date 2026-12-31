"""One disposable Supabase CLI project only. Reuse the pinned Chrome and Auth harness."""
import runpy
from pathlib import Path
runpy.run_path("supabase/tests/brain11-prepare.py")
base = Path("supabase")
def migration(stamp):
    return next((base/"migrations").glob(stamp+"_*")).read_text()
def section(src,begin,end):
    return src[src.index(begin):src.index(end,src.index(begin))]
print("create extension if not exists pg_net;")
print(migration("20261206221500").split("create table private.eli_control_audit")[0])
print("""alter table private.eli_control_probe add column consecutive_failures int default 0;
alter table private.eli_admin_memory add column diagnostic_plan text, add column diagnostic_retries integer not null default 0,
 add column incident_service text, add column incident_start timestamptz;
alter table private.eli_control_probe enable row level security;
alter table private.eli_control_state enable row level security;""")
print(migration("20261206235900").split("create function public.eli_diagnostic_task")[0])
print((base/"patches/eli_v29_anticipation.sql").read_text().split("-- A visit")[0])
print((base/"patches/eli_v30_goals.sql").read_text().split("do $attach$")[0])
baseline = (base/"tests/v28-isolated.sql").read_text()
for name in ["public.eli_operational_repair","private.eli_investigate_plan","private.eli_run_diagnostic_tasks"]:
    print(section(baseline, "CREATE OR REPLACE FUNCTION "+name+"(", "$function$;").replace("owner@example.invalid","owner-v27@example.test")+"$function$;")
print("revoke all on function public.eli_operational_repair(text,uuid) from public,anon,authenticated;")
v28=migration("20261218200000")
print(section(v28,"create function private.eli_v28_observe","create function private.eli_v28_scan"))
print(section(v28,"do $change$\ndeclare f text := pg_get_functiondef('private.eli_run_diagnostic_tasks()", "end $change$;")+"end $change$;")
print((base/"patches/eli_consolidated_recovery.sql").read_text())
print("notify pgrst,'reload schema';")
# Observe real responses only. Hard cap and strict external destination list.
transport=(base/"tests/brain11-transport.mjs").read_text().replace("++calls>2","++calls>6")
transport=transport.replace("13,27,41","13,27,41|26,21,47")
transport=transport.replace('if(url.origin!==', '''if(!["127.0.0.1","localhost","api.github.com","api.groq.com","console.groq.com"].includes(url.hostname))throw Error("QA origin");
 if(url.origin==="https://api.github.com"){
   if(url.pathname!=="/repos/EDDELI1985/eddeli/git/ref/heads/main")throw Error("QA endpoint");
   const headers=new Headers(init?.headers);
   headers.set("Authorization","Bearer "+Deno.env.get("GH_QA_READ"));
   const result=await send(input,{...init,headers,redirect:"error"});
   console.log("QA_HEAD "+result.status);
   return result;
 }
 if(url.origin!==''')
(base/"tests/real-transport.mjs").write_text(transport)
run=base/"tests/brain11-run.mjs"
src=run.read_text().split('const sample=')[0].replace('brain11-transport.mjs','real-transport.mjs').replace('ELI_BRAIN_ENABLED: "true",','ELI_BRAIN_ENABLED: "true", ELI_RECOVERY_ENABLED: "true",')
src=src.replace('PATH: process.env.PATH,','PATH: process.env.PATH, GH_QA_READ: process.env.GH_QA_READ,')
src=src.replace('if(line==="QA_OFFLINE")','if(/^QA_HEAD [0-9]{3}$/.test(line)) console.log(line); if(line==="QA_OFFLINE")')
if __import__('os').environ.get('ELI_QA_OFFLINE')=='1':
    src=src.replace('assert.ok(qaKey);','assert.ok(!qaKey);').replace('WHATSELI_GROQ_API_KEY: qaKey,','')
    local=base/"tests/real-transport.mjs"
    local.write_text(transport.replace('if(++calls>6)', 'if(url.hostname==="api.groq.com")'))
run.write_text(src+(base/"tests/real-checks.mjs").read_text())
