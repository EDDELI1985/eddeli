// Disposable real Auth, PostgREST, Postgres, cron, Chrome and provider. No response substitution.
const {Client}=require("pg");
assert.ok(["localhost","127.0.0.1"].includes(new URL(process.env.DB_URL).hostname));
const connect=async()=>{const c=new Client({connectionString:process.env.DB_URL});await c.connect();return c};
const db=await connect();
const rows=async(sql,...args)=>(await db.query(sql,args)).rows;
const val=async(...args)=>Object.values((await rows(...args))[0])[0];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const gateway=process.env.QA_GATEWAY;
assert.match(gateway,/^172\.\d+\.\d+\.\d+$/);
const localEdge=edgeHealth.replace("127.0.0.1",gateway);
after(async()=>{console.log("QA_TOTAL",usage.length,usage.reduce((a,b)=>a+b.tokens,0));await db.end()});
async function board(app,action="read",args={},expected=200){
 const res=await app.context.request.post(origin+"/rest/v1/rpc/eli_v30_board",{headers:app.headers,data:{p_action:action,p_args:args}});
 assert.equal(res.status(),expected);return res.json();
}
let proofId,sha,counts,median;
test("WhatsEli selects real 120B for a constraint problem regardless of background work",async()=>{
 const question="Problema de lógica. Ordena A, B, C y D una vez cada una. A va antes de C, B inmediatamente después de D y C nunca en el cuarto lugar. Enumera todos los órdenes válidos. Si además B debe ir antes de C, ¿cuántos quedan? Responde solo en el formato ORDENES=... TOTAL=... RESTAN=...";
 const permute=s=>s.length?[...s].flatMap(c=>permute(s.replace(c,"")).map(rest=>c+rest)):[""];
 const all=permute("ABCD");
 const valid=all.filter(x=>x.indexOf("A")<x.indexOf("C")&&x.includes("DB")&&!x.endsWith("C"));
 const remaining=valid.filter(x=>x.indexOf("B")<x.indexOf("C"));
 await ui(async send=>{
  const i=usage.length;
  const {reply}=await send(question);
  const event=usage[i];
  assert.ok(usage.length===i+1&&event?.model==="openai/gpt-oss-120b"&&event.http===200&&event.stop&&event.tokens>0);
  const normalized=reply.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f\s*_]/g,"").replace(/^DAIROVIS[,.:]*/,"");
  const expected="ORDENES="+valid.join(",")+"TOTAL="+valid.length+"RESTAN="+remaining.length;
  console.log("QA_LOGIC",all.length,normalized===expected,normalized===expected?expected:"format or value mismatch");
  assert.equal(normalized,expected);
 });
});
test("real account, persisted work, expired lease, pg_cron and one report",async()=>{
 const app=await session(owner,"admin");
 try{
  const saved=await app.send("Recuerda: "+marker);
  assert.ok(saved.reply.includes("Guardé tu instrucción"));ownerRequest=saved.id;
  const queued=await app.send("Tarea V28 con informe: "+topic);
  job=queued.id;assert.ok(queued.reply.includes(job));
  const page=app.page;
  await page.locator("#back").click();await page.locator("#tabProfile").click();
  const logout=page.waitForResponse(r=>r.url().includes("/auth/v1/logout")&&r.request().method()==="POST");
  await page.locator("#logout").click();assert.ok((await logout).ok());
 }finally{await app.context.close()}
 assert.equal(browser.contexts().length,0);
 const taken=await val("select public.eli_v27_worker('claim')");
 assert.ok(taken.id===job&&taken.status==="working");
 console.log("PASS Auth owner signed out, browser contexts 0, abandoned real lease for 60s");
 await val("select vault.create_secret($1,'eli_v27_worker_url')",localEdge+"/v27-worker");
 await val("select vault.create_secret($1,'eli_v27_worker_secret')",workerSecret);
 await val("select vault.create_secret($1,'eli_v27_worker_gateway')",anon);
 await val("select cron.schedule('eli-v27-accept','5 seconds','select private.eli_v27_dispatch()')");
 const start=Date.now();
 let task;
 do{
  await wait(3000);
  [task]=await rows("select status,last_error,report_id,evidence,lease_until<now() expired from private.eli_v27_tasks where id=$1",job);
 }while(Date.now()-start<138000&&["queued","working"].includes(task.status));
 await val("select cron.unschedule('eli-v27-accept')");
 console.log("QA_CRON",task.status,task.last_error,Math.round((Date.now()-start)/1000),await rows("select status_code,error_msg is null as ok from net._http_response limit 3"));
 assert.equal(task.status,"completed");
 proofId=task.report_id;
 assert.ok(proofId&&task.evidence.length===1&&task.evidence[0].tool==="github");
 sha=task.evidence[0].data.sha;
 const head=await fetch(github+"commits/main",{headers:{Authorization:"Bearer "+process.env.GH_QA_READ},redirect:"error"});assert.ok(head.ok);
 const live=await head.json();assert.equal(sha,live.sha);
 counts=[live.stats.additions,live.stats.deletions,live.stats.total];
 median=counts.toSorted((a,b)=>a-b)[1];
 assert.equal(await val("select count(*)::int from public.whatseli_messages where request_id=$1 and user_id=$2 and sender='eli' and position($3 in body)>0",proofId,owner.id,sha),1);
 assert.equal(await val("select public.eli_v27_worker('claim')"),null);
 console.log("PASS cron recovery, private report unique, GitHub independent comparison",sha.slice(0,8),counts);
});
test("authenticated memory on a new login",async()=>{
 const app=await session(owner,"admin");
 try{
  assert.ok((await app.send("¿Qué recuerdas?")).reply.includes(marker));
  console.log("PASS Auth re-login memory");
 }finally{await app.context.close()}
});
test("real 20B on simple arithmetic",async()=>{
 const app=await session(owner,"admin");
 try{
  const i=usage.length;
  const simple=await app.send("¿Cuánto es siete por ocho? Responde solo en cifras.");
  assert.ok(/\b56\b/.test(simple.reply)&&usage[i]?.model?.endsWith("-20b"));
  console.log("PASS simple 56 via 20b");
 }finally{await app.context.close()}
});
test("verified task status from a fresh session",async()=>{
  assert.ok(sha&&counts);
  await ui(async send=>{
  const check=await send("Estado tarea V28 "+job);
  assert.ok(check.reply.includes(job)&&check.reply.includes(sha)&&check.reply.includes("informe privado guardado"));
  });
});
test("120B planning and V30 goal based on independently verified GitHub data",async()=>{
 const app=await session(owner,"admin");
 try{
  const i=usage.length;
  assert.ok(counts);
  const n=counts[2];
  const {reply}=await app.send("Planifica un ejercicio de revisión con restricciones. Hay "+n+" líneas cambiadas. Reparte todas en dos días enteros sin repetir. Minimiza la diferencia y asigna la mayor carga al primero si hay empate entre las opciones. Da los totales en cifras sin separador de miles, una línea por día con formato A = número y B = número, y comprueba la suma.");
  const a=Number(reply.match(/\bA\s*[=:]\s*(\d+)/i)?.[1]), b=Number(reply.match(/\bB\s*[=:]\s*(\d+)/i)?.[1]);
  console.log("QA_PLAN",n,a,b);
  assert.ok(a===Math.ceil(n/2)&&b===Math.floor(n/2)&&usage[i]?.model==="openai/gpt-oss-120b"&&usage[i].stop&&usage[i].http===200);
  const {day}=await board(app);
  const goal=await board(app,"set",{day,horizon:"day",metric:"reserved",target:a});
  assert.equal(goal.goals[0].target,a);
 }finally{await app.context.close()}
});
test("store verified statistics independently of the plan",async()=>{
  assert.ok(counts);
  await waitWindow();
  await ui(async send=>{
  const saved=await send("Recuerda: serie de control = "+counts.join(", "));
  assert.ok(saved.reply.includes("Guardé tu instrucción"));
  console.log("PASS memory series from verified GitHub stats");
  });
});
for(const [profile,role] of [[rep,"representative"],[client,"client"]]){
 test(role+" real Auth with owner message, RPC, memory and task denials",async()=>{
  const app=await session(profile,role);
  try{
   const {context,headers,send,page}=app;
   const ids=[job,ownerRequest,proofId].filter(Boolean);assert.ok(ids.length>=2);
   const check=await context.request.get(origin+"/rest/v1/whatseli_messages?select=id&request_id=in.("+ids.join(",")+")",{headers});
   assert.equal(check.status(),200);assert.deepEqual(await check.json(),[]);
   const mem=await context.request.post(origin+"/rest/v1/rpc/eli_memory_recent",{headers,data:{}});
   assert.equal(mem.status(),403);
   await board(app,"read",{},403);await board(app,"set",{target:1},403);
   assert.ok((await send("Estado tarea V28 "+job,403)).reply.includes("propietaria"));
   await page.locator("#outboxDiscard").waitFor({state:"visible"});
   assert.ok((await send("Estado de mi plan V30")).reply.includes("reservado"));
   assert.ok(await page.locator("#outboxDiscard").isVisible());
   console.log("PASS",role,"RLS filtered",ids.length,"owner records, memory, task, board read/write 403");
  }finally{await app.context.close()}
 });
}
test("controlled real SQL lock, authorized selector, signed exchange and verified retry",async()=>{
 const lock=await connect();
 const issue=randomUUID(),prior=randomUUID();
 const runner="select private.eli_run_diagnostic_tasks()";
 try{
  await lock.query("begin; lock table private.eli_control_probe in access exclusive mode");
  await db.query("set lock_timeout='250ms'");
  for(const id of [prior,issue]){
   await rows("insert into private.eli_admin_memory(owner_id,request_id,note,kind,diagnostic_state,incident_service,incident_start) values($1,$2,'QA lock','task','queued','QA diagnostic',clock_timestamp())",owner.id,id);
  }
  await db.query(runner);
  assert.equal(await val("select count(*)::int from private.eli_admin_memory where diagnostic_state='blocked' and diagnostic_evidence->>'sqlstate'='55P03'"),2);
 }finally{await lock.query("rollback");await lock.end();await db.query("reset lock_timeout")}
 // Establish a real successful historical diagnostic. This manual retry is scoped to prior only.
 await db.query("begin");
 try{
  await val("select set_config('request.jwt.claim.sub',$1,true)",owner.id);
  const retry=await val("select public.eli_operational_repair('retry_diagnostic',$1)",prior);
  assert.equal(retry.estado,"reencolada");
  await db.query(runner);
  // Label the verified precedent in the legacy format expected by V25/37.
  const tagged=await rows(`update private.eli_admin_memory set diagnostic_evidence=diagnostic_evidence||
   '{"recovery":{"code":"55P03","action":"retry_diagnostic"}}'::jsonb
   where request_id=$1 and diagnostic_state='verified' and diagnostic_retries=1 and diagnostic_evidence ? 'consultado' returning 1`,prior);
  assert.equal(tagged.length,1);
  const blocked=await val("select private.eli_apply_authorized_recovery($1,$2)",issue,prior);
  assert.equal(blocked.estado,"sin_autorizacion");
  await db.query("commit");
 }catch(e){await db.query("rollback");throw e}
 assert.equal(await val("select diagnostic_retries from private.eli_admin_memory where request_id=$1",issue),0);
 console.log("PASS actual lock 55P03, prior diagnostic recovered and tagged, unauthorized selector blocked");
 await val("select vault.create_secret(gen_random_uuid()::text,'eli_recovery_worker_signing_key')");
 await val("select vault.create_secret($1,'eli_recovery_worker_url')",localEdge);
 await val("select vault.create_secret($1,'eli_recovery_worker_gateway_key')",anon);
 // Only replace the target allowlist in this disposable database with ONE exact local endpoint.
 const definition=await val("select pg_get_functiondef('private.eli_dispatch_recovery_selection()'::regprocedure)");
 const replaced=definition.replace(/worker_url !~ '[^']+'/, "worker_url <> '"+localEdge+"'");
 assert.notEqual(replaced,definition);await db.query(replaced);
 await rows("insert into private.eli_control_audit(actor,request_id,action) values($1,$2,$3)",owner.id,issue,"ELI37 autorización retry_diagnostic:"+prior);
 const before=usage.length;
 await db.query(runner);
 let decision;
 for(let i=0;i<24&&!decision;i++){
  await wait(800);
  decision=(await rows("select action from private.eli_control_audit where request_id=$1 and action like 'ELI37 decisión:%'",issue))[0]?.action;
 }
 console.log("QA_RECOVERY",decision,await rows("select status_code,error_msg is null as ok from net._http_response limit 4"));
 assert.equal(decision,"ELI37 decisión:reencolada");
 assert.ok(usage.length===before+1&&usage[before].model?.endsWith("-20b")&&usage[before].stop);
 await db.query(runner);await db.query(runner);
 assert.equal(await val("select count(*)::int from private.eli_admin_memory where request_id=$1 and diagnostic_state='verified' and diagnostic_retries=1 and diagnostic_evidence ? 'consultado'",issue),1);
 assert.equal(await val("select count(*)::int from public.whatseli_messages where user_id=$1 and body like '%(verified)%' and position($2 in body)>0",owner.id,issue),1);
 console.log("PASS Groq selected, authorization rechecked in SQL, verified once with private notice");
});
test("new session: V30 read",async()=>{
 if(!counts)throw Error("No verified source");
 await ui(async send=>{
  const plan=await send("Estado de mi plan V30");
  assert.ok(plan.reply.includes(Math.ceil(counts[2]/2)+" reservas de objetivo"));
  console.log("PASS V30 target read via chat");
 });
});
test("provider Python plus browser on persisted data",async()=>{
 if(!counts)throw Error("No verified source");
 await ui(async send=>{
  const i=usage.length;
  const {reply}=await send("Investiga en internet: lenguaje compatible con Code Execution en Groq Docs y calcula con Python la mediana de la serie de control guardada");
  const source=reply.match(webSource)?.[0];
  const res=source&&await fetch(source,{redirect:"error"});
  const readable=res?.ok&&/\bPython\b/i.test(await res.text());
  const correct=reply.includes("Mediana = "+median)&&reply.includes("valor central");
  const confirmed=reply.includes("Extractos comprobados")&&/Python/i.test(reply.split("Cálculo sobre")[0]);
  console.log("QA_COMBINED",{correct,median,readable:!!readable,confirmed,source});
  assert.ok(correct&&confirmed&&readable&&usage.length===i+2&&usage[i].python&&usage[i+1].search&&!usage[i+1].privateQuery);
  assert.ok(usage.slice(i).every(u=>u.model==="openai/gpt-oss-120b"&&u.http===200&&u.stop));
 });
});

test("shared outbox: two live Chromium tabs, one authenticated POST per message",async()=>{
 const app=await session(owner,"admin");
 const {context,page,send}=app;
 try{
  const second=await context.newPage();
  second.setDefaultTimeout(15000);
  await second.goto(origin+"/whatseli/",{waitUntil:"domcontentloaded"});
  await second.locator("#inbox").waitFor({state:"visible"});
  await second.locator("#openChat").click();
  await second.locator("#message").waitFor({state:"visible"});
  for(const tab of [page,second]){
   assert.ok(await tab.evaluate(()=>!!navigator.locks?.request && !document.hidden));
  }
  const ids=[];
  // Hold the first real request in flight for one polling interval.
  // Both tabs can observe the pending item. No responses are mocked.
  await context.route("**/functions/v1/whatseli-chat",async route=>{
   if(route.request().method()==="POST"){
    ids.push(route.request().postDataJSON().request_id);
    if(ids.length===1)await wait(3600);
   }
   await route.continue();
  });
  const first=await send("Estado de mi plan V30");
  assert.ok(first.reply.includes("Plan privado"));
  assert.deepEqual(ids,[first.id]);
  const next=await send("Estado de mi plan V30");
  assert.notEqual(first.id,next.id);
  assert.deepEqual(ids,[first.id,next.id]);
  assert.equal(await val("select count(*)::int from public.whatseli_messages where user_id=$1 and sender='eli' and request_id=any($2::uuid[])",owner.id,ids),2);
  console.log("PASS two tabs, two distinct messages, two real POSTs, two private replies");
 }finally{await context.close()}
});
