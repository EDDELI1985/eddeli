// Invoke only from the isolated workflow, within a single disposable psql session.
import {spawn} from "node:child_process";
import {createInterface} from "node:readline";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
if(!process.env.PGHOST?.startsWith("/tmp/"))throw Error("requires disposable Unix socket");
const p=spawn("psql",["-X","-qAt","-v","ON_ERROR_STOP=1","-d","postgres"],{stdio:["pipe","pipe","inherit"]});
const lines=createInterface({input:p.stdout})[Symbol.asyncIterator]();
const send=sql=>p.stdin.write(sql+"\n");
async function line(){const l=await lines.next();if(l.done)throw Error("psql exited");return l.value}
const lit=v=>v==null?"null":"'"+String(v).replaceAll("'","''")+"'";
async function q(sql){send(sql+";");let value=await line();return value?JSON.parse(value):null}
const script=await readFile(new URL("v28-isolated.sql",import.meta.url),"utf8");
send(script.split("do $qa$")[0]);
send("\\echo fixture_ready");
while(await line()!=="fixture_ready"){}
const id=()=>crypto.randomUUID(),owner=await q("select to_json(auth.uid())"),rep=id(),client=id(),sha="a".repeat(40);
const secret="isolated-worker-".repeat(3),url="https://local.example/functions/v1/whatseli-chat";
let plan={supported:true,tools:["agenda","academia","github"]},plannerPayloads=[],edge;
async function serviceRpc(name,a){
 assert(["eli_v27_worker","eli_v27_chat"].includes(name));
 const args=name==="eli_v27_chat"?[a.p_actor,a.p_action,a.p_id,a.p_objective,a.p_notify]:[a.p_action,a.p_id,a.p_lease,a.p_data==null?null:JSON.stringify(a.p_data)];
 return await q("select public."+name+"("+args.map(lit).join(",")+")");
}
const env = new Map([
  ["WHATSELI_OWNER_EMAIL","owner@example.invalid"],["WHATSELI_REPRESENTATIVE_USER_ID",rep],
  ["SUPABASE_URL", "https://local.example"], ["SUPABASE_ANON_KEY", "local-anon"],
  ["SUPABASE_SERVICE_ROLE_KEY", "local-service"], ["WHATSELI_GROQ_API_KEY", "local-groq"],
  ["ELI_V27_ENABLED", "true"], ["ELI_V27_WORKER_SECRET", secret],
]);
globalThis.Deno = { env: { get: name => env.get(name) }, serve: handler => { edge = handler; } };
globalThis.fetch = async (input, init = {}) => {
  const address = new URL(input);
  const headers = new Headers(init.headers);
  const token = headers.get("Authorization");
  const user = token?.split(" ")[1];
  if (address.hostname === "api.groq.com") {
    assert.equal(token, "Bearer local-groq");
    assert.equal(init.redirect, "error");
    plannerPayloads.push(JSON.parse(init.body));
    return Response.json({ choices: [{ message: { content: JSON.stringify(plan) } }] });
  }
  if (address.hostname === "api.github.com") {
    assert.equal(address.pathname, "/repos/EDDELI1985/eddeli/git/ref/heads/main");
    assert.equal(token, null);
    assert.equal(init.redirect, "error");
    return Response.json({ ref: "refs/heads/main", object: { sha, type: "commit" } });
  }
  if (address.pathname === "/auth/v1/user") {
    if (![owner, rep, client].includes(user)) return Response.json({}, { status: 401 });
    return Response.json({ id: user, email_confirmed_at: "2026-12-01",
      email: user === owner ? "owner@example.invalid" : "fixture@example.test" });
  }
  if (address.pathname.endsWith("/whatseli_contacts")) return Response.json([{ user_id: "fixture" }]);
  if (address.pathname.endsWith("/whatseli_messages")) {
    if (init.method === "POST") {
      for (const row of JSON.parse(init.body)) {
        await q("insert into public.whatseli_messages(user_id,request_id,sender,body) values ("+[row.user_id,row.request_id,row.sender,row.body].map(lit).join(",")+") on conflict do nothing returning 1");
      }
    }
    return Response.json([]);
  }
  if (address.pathname.endsWith("/whatseli_admin_role")) {
    return Response.json(user === owner ? "admin" : user === rep ? "representative" : "client");
  }
  if (address.pathname.endsWith("/rpc/eli_control_read")) {
    assert.equal(user,owner);
    return Response.json(await q("select public.eli_control_read()"));
  }
  if (address.pathname.includes("/rpc/eli_v27_")) {
    assert.equal(token, "Bearer local-service");
    try {
      return Response.json(await serviceRpc(address.pathname.split("/").at(-1), JSON.parse(init.body)));
    } catch (error) {
      if (error.code === "42501") return Response.json({}, { status: 403 });
      throw error;
    }
  }
  throw Error("Unexpected request " + address);
};
await import("../functions/whatseli-chat/index.ts");

const command = (message, actor = owner, request_id = id()) => edge(new Request(url, {
  method: "POST", headers: { Authorization: "Bearer " + actor },
  body: JSON.stringify({ message, request_id }),
}));
const tick = (workerSecret = secret) => edge(new Request(url + "/v27-worker", {
  method: "POST", headers: workerSecret ? { "x-eli-worker-secret": workerSecret } : {},
}));

try {
 const objective="ELI, revisa la agenda de EDDELI y Club ELI, consulta los cursos y matrículas de Academia, comprueba el último commit de GitHub y prepara un informe privado para mí. Continúa trabajando aunque cierre la aplicación.";
 const key=id();
 for(const actor of [rep,client]) {
   assert.equal((await command(objective,actor)).status,403);
   assert.match((await (await command("Centro de control",actor)).json()).reply,/reservado/);
 }
 assert.equal((await tick("bad-token")).status,403);
 assert.match((await (await command("Cambia la automatización")).json()).reply,/autorización/);
 assert.match((await (await command("Contrata un servicio")).json()).reply,/prohibida/);
 assert.match((await (await command(objective,owner,key)).json()).reply,/Recibida/);
 assert.equal((await tick()).status,200);
 assert.equal(await q("select cursor from private.eli_v27_tasks where id="+lit(key)),2);
 // No UI or authenticated chat calls between checkpoints.
 assert.equal((await tick()).status,200);
 assert.equal(plannerPayloads.length,1);
 const outcome=await q("select json_build_object('status',t.status,'body',m.body,'own',m.user_id=t.actor) from private.eli_v27_tasks t join public.whatseli_messages m on m.request_id=t.report_id where t.id="+lit(key));
 assert.equal(outcome.status,"completed");assert(outcome.own);
 assert.match(outcome.body,/ELI V28/);assert(outcome.body.includes(sha));
 assert.equal((await (await tick()).json()).processed,0);
 assert.equal(await q("select count(*) from public.whatseli_messages where body like 'Completada · Informe privado ELI V28%'"),1);
 send("select private.eli_control_collect();");await line();
 assert.match((await (await command("ELI, estado de ELI")).json()).reply,/Última supervisión/);
 assert.equal(await q("select count(*) from private.eli_admin_memory where incident_service='V28/Informes de tareas'"),0);
 console.log("PASS WhatsEli handler + PostgreSQL · 3 roles · 2 ticks · 1 report · 1 simulated Groq plan · zero real HTTP");
 send("rollback;");
 assert.equal(await q("select to_json(to_regclass('private.eli_v27_tasks') is null)"),true);
 console.log("PASS integration rollback");
}finally{p.stdin.end()}
