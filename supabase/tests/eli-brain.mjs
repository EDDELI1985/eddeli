// Run with Node 24, no network or production secrets. Exercises the actual handler.
import assert from "node:assert/strict";
import test from "node:test";
import {checkedWeb,checkedPython,dataset,recentFailure,webMiss,incomplete,large,small} from "../functions/_shared/eli-brain.ts";
let handler;
const env={SUPABASE_URL:"https://fixture.invalid",SUPABASE_ANON_KEY:"fixture",SUPABASE_SERVICE_ROLE_KEY:"test",WHATSELI_OWNER_EMAIL:"user@example.invalid",WHATSELI_GROQ_API_KEY:"fixture",ELI_BRAIN_ENABLED:"true"};
globalThis.Deno={serve:fn=>{handler=fn},env:{get:k=>env[k]}};
await import("../functions/whatseli-chat/index.ts");
const {brainTool,verifiedEliIdentity}=await import("../functions/_shared/eli-v25-engine.ts");
const logic="Cuatro trabajos A, B, C, D ocupan, cada uno, un solo turno distinto de 1 a 4. A va antes de C, B inmediatamente después de D, C nunca en el 4. Enumera todos los órdenes válidos. Si se exige además que B vaya antes de C, indica cuántos quedarían. Solo respuesta breve.";
const data="Calcula con Python suma, media y mediana: 25,3,7,9,16";
const query="Investiga en internet: lenguaje compatible con Code Execution en Groq Docs";
const url="https://console.groq.com/docs/tool-use/built-in-tools/code-execution";
const quote="Only Python is currently supported for code execution.";
const choice=(content,executed_tools=[],finish_reason="stop")=>({finish_reason,message:{content,executed_tools}});
const py=choice("resultado no fiable",[{name:"python",type:"function",output:'{"sum":60,"mean":12.0,"median":9}'}]);
const web=choice(quote+"\n"+url+"【2†L1-L4】",[{name:"browser.search",type:"browser_search"},{name:"browser.open",output:"L0: L1: URL: "+url+" L2: "+quote}]);
let messages=[],calls=[],quota=[],notes=[],queries=[],supplied,status;
const ok=x=>Response.json(x);
globalThis.fetch=async (input,init={})=>{
 const u=new URL(input),path=u.pathname;
 if(u.hostname==="api.groq.com"){
  calls.push(JSON.parse(init.body));
  return Response.json({choices:[supplied],usage:{total_tokens:110}},{status,headers:{"x-ratelimit-remaining-requests":"22","x-ratelimit-remaining-tokens":"123"}});
 }
 if(u.hostname==="console.groq.com"){queries.push(path);return new Response(path==="/llms.txt"?"- [Code Execution]("+url+")":quote+" For GPT OSS Code Execution.")}
 if(u.hostname!=="fixture.invalid")throw Error("network disabled");
 if(path==="/auth/v1/user")return ok({id:"owner",email:env.WHATSELI_OWNER_EMAIL,email_confirmed_at:"date"});
 if(path.endsWith("whatseli_contacts"))return ok([{user_id:"owner"}]);
 if(path.endsWith("whatseli_messages")){
  if(init.method==="POST"){messages.push(...JSON.parse(init.body).map(v=>({...v,created_at:new Date().toISOString()})));return ok(true);}
  assert.equal(u.searchParams.get("user_id"),"eq.owner");
  if(u.searchParams.has("request_id"))return ok(messages.filter(r=>r.sender==="eli"&&r.request_id===u.searchParams.get("request_id").slice(3)));
  return ok(messages.filter(r=>!u.searchParams.has("sender")||r.sender==="user").slice(-8).reverse());
 }
 const args=JSON.parse(init.body);
 if(path.endsWith("whatseli_admin_role"))return ok("admin");
 if(path.endsWith("eli_record_groq_quota")){quota.push(args);return ok(true);}
 if(path.endsWith("eli_memory_save")){notes.push({kind:"note",id:args.p_request,note:args.p_note});return ok(true);}
 if(path.endsWith("eli_memory_manage"))return ok(notes);
 if(path.endsWith("eli_chat_operational_read")&&args.p_domain==="agenda"){
  const day=args.p_from;queries.push(path);
  return ok({domain:"agenda",from:day,to:day,data:{club_verified:true,days:{[day]:{reserved:2,completed:0,pending:1,to_confirm:1,rejected:0,paid_without_amount:0,expected:300}},receipts:{[day]:{count:0,total:0}},created:{[day]:2},cancellations:{[day]:{recorded:0,scheduled:0}}}});
 }
 if(path.endsWith("eli_v21_audit"))return ok(true);
 return new Response(null,{status:403});
};
async function ask(message,answer,statusCode=200,id=crypto.randomUUID()){
 supplied=answer;status=statusCode;
 const r=await handler(new Request("https://fixture.invalid/whatseli-chat",{method:"POST",headers:{authorization:"Bearer fixture"},body:JSON.stringify({message,request_id:id})}));
 assert.equal(r.status,200);return (await r.json()).reply;
}
test.beforeEach(()=>{messages=[];calls=[];quota=[];notes=[];queries=[];env.ELI_BRAIN_ENABLED="true";});
test("same constraints: previous tool routing vs candidate",async()=>{
 env.ELI_BRAIN_ENABLED="false";const before=await ask(logic,choice("ACDB, 0"));
 assert.equal(calls[0].model,small);assert.ok(calls[0].tools.length);assert.doesNotMatch(before,/ACDB/);
 env.ELI_BRAIN_ENABLED="true";messages=[];
 assert.match(await ask(logic,choice("ACDB, 0")),/ACDB/);
 assert.equal(calls[1].model,large);assert.equal(calls[1].reasoning_effort,"medium");assert.equal(calls[1].tools,undefined);
});
test("small model, retained tools and idempotent reply",async()=>{
 const id=crypto.randomUUID();await ask("Hola, dime una frase.",choice("Buen día"),200,id);
 assert.match(await ask("Hola, dime una frase.",null,200,id),/Buen día/);assert.equal(calls.length,1);assert.equal(calls[0].model,small);assert.ok(calls[0].tools.length);
});
test("reject truncated response and adjust next budget using persisted feedback",async()=>{
 const r=await ask(logic,choice("Orden(es)",[],"length"));assert.ok(r.includes(incomplete));
 await ask(logic,choice("ACDB, 0"));assert.deepEqual(calls.map(x=>x.max_completion_tokens),[2048,2600]);
});
test("profile checks and denial before built-in invocation",async()=>{
 for(const id of ["client","representative","admin",null])assert.equal(await brainTool(id,query,"tema",[],null,"fake"),null);
 assert.notEqual(verifiedEliIdentity({email:env.WHATSELI_OWNER_EMAIL},"admin"),"owner");assert.equal(calls.length,0);
});
test("stored preference is context, not a substitute for an answer",async()=>{
 assert.match(await ask("Recuerda: usa listas breves para informes",null),/Guardé/);
 const reply=await ask("Compara dos formatos para informes",choice("Dos formatos comparados"));
 assert.match(reply,/Dos formatos comparados/);assert.match(calls[0].messages.at(-1).content,/listas breves/);
});
test("Python uses numbers only, verifies stdout independently",async()=>{
 notes=[{kind:"note",note:"private-fact"}];const r=await ask(data,py);
 assert.match(r,/Suma = 60/);assert.match(r,/Media = 12/);assert.match(r,/Mediana = 9/);
 assert.doesNotMatch(r,/no fiable/);assert.doesNotMatch(JSON.stringify(calls),/private-fact/);
 assert.deepEqual(calls[0].tools,[{type:"code_interpreter"}]);assert.equal(quota[0].p_requests,22);
});
test("no fake execution, error or wrong result accepted",()=>{
 for(const output of ['{"sum":61,"mean":12,"median":9}',"Traceback","{}"])assert.equal(checkedPython(choice("60",[{name:"python",output}]),dataset(data)),null);
 assert.equal(checkedPython(choice("60"),dataset(data)),null);
 assert.equal(dataset("Python: import os"),null);assert.equal(dataset("Python suma: 12345678,8"),null);
});
test("verified link, no private history and no operational tools",async()=>{
 messages=[{sender:"eli",body:"internal-memory"}];const reply=await ask(query,web);
 assert.ok(reply.includes(url));assert.ok(reply.includes(quote));assert.doesNotMatch(reply,/【/);
 assert.deepEqual(calls[0].tools,[{type:"browser_search"}]);assert.ok(calls[0].messages[0].content.includes("lenguaje compatible con Code Execution en Groq Docs."));assert.doesNotMatch(JSON.stringify(calls),/internal-memory/);
});
test("reject invented quotes, false domains, missing traces and truncation",()=>{
 for(const c of [choice(web.message.content),choice(web.message.content.replace("Only","Never"),web.message.executed_tools),choice(web.message.content.replace("console.groq.com","fake.invalid"),web.message.executed_tools),{...web,finish_reason:"length"}])assert.equal(checkedWeb(c),null);
});
test("sensitive queries do not reach any external research source",async()=>{
 for(const topic of ["clave gsk_synthetic","persona@example.invalid","teléfono 55555555","agenda de mis clientas"]){
 assert.match(await ask("Busca en internet: "+topic,null),/tema público/);}
 assert.equal(calls.length+queries.length,0);
});
test("400 uses catalogs, suppresses new inference, ignores spoofed or expired feedback",async()=>{
 assert.match(await ask(query,null,400),/Groq Docs/);assert.ok(queries.length>=2);
 await ask(query,null);assert.equal(calls.length,1);
 assert.equal(recentFailure([{sender:"user",body:"Dairovis, "+webMiss,created_at:new Date().toISOString()}],webMiss),false);
 assert.equal(recentFailure(messages,webMiss,Date.now()+310000),false);
});
test("429 recorded once with no retry or invented answer",async()=>{
 assert.match(await ask(data,null,429),/cuota/);assert.equal(calls.length,1);assert.equal(quota[0].p_http,429);
});
test("authorization gate survives brain enablement",async()=>{
 assert.match(await ask("Publica una versión",null),/autorización/);assert.equal(calls.length,0);
});

test("live-data intent uses existing RPC even if the model invents a number",async()=>{
 const answer=await ask("¿Cuántos turnos tengo hoy en mi agenda?",choice("Hay 99"));
 assert.match(answer,/2 citas programadas/);assert.doesNotMatch(answer,/Hay 99/);
 assert.equal(queries.length,1);assert.ok(calls[0].tools.every(t=>t.type==="function"));
});
test("preserve decimal commas with semicolon separators",()=>{
 assert.deepEqual(dataset("Python suma: 10,75; 12,25"),{ops:["sum"],values:[10.75,12.25]});
 assert.equal(dataset("Python suma excepto negativos: 2,3,-4"),null);
});
test("Python cooldown and isolation from other tools",async()=>{
 assert.match(await ask(data,choice("60")),/No pude confirmar/);
 assert.match(await ask(data,py),/pausa/);assert.equal(calls.length,1);
 assert.match(await ask(query,web),/Extractos comprobados/);assert.equal(calls.length,2);
});
test("unsafe protocol, credentials and malformed model output fail closed",()=>{
 for(const bad of ["http://localhost", "https://user:pass@example.org","https://example.org/?token=foo","https://127.0.0.1"]){
  const fake=choice(quote+"\n"+bad,[{name:"browser.search"},{name:"browser.open",output:"URL: "+bad+" "+quote}]);
  assert.equal(checkedWeb(fake),null);
 }
 assert.equal(checkedWeb(choice("missing source",web.message.executed_tools)),null);
});

const savedSeriesRequest=query+" y calcula con Python la mediana de la serie de control guardada";
const runPython=output=>choice("Mediana = 41",[{name:"python",output}]);
test("single statistic accepts checked numerical Python representations only",()=>{
 const series=dataset("Calcula con Python mediana: 13,27,41,53,91");
 for(const output of ['{"median":41}',"{'median': 41.0}\n","41\n","4.1e1"])
  assert.match(checkedPython(runPython(output),series),/Mediana = 41/);
 for(const output of ["", "41 personas", "{'median': 42}",'{"mean":41}', '{"median":41,"median":41}',"Traceback\n41","{'median': NaN}","[41]","41; print(41)"])
  assert.equal(checkedPython(runPython(output),series),null);
 assert.equal(checkedPython(runPython("41"),dataset(data)),null);
});
test("stored numeric series stays out of browser search; result and source both checked",async()=>{
 await ask("Recuerda: serie de control = 13, 27, 41, 53, 91",null);
 const original=globalThis.fetch;
 globalThis.fetch=async (input,init)=>{
  if(new URL(input).hostname==="api.groq.com")
   supplied=JSON.parse(init.body).tools[0].type==="code_interpreter"?runPython("{'median': 41}"):web;
  return original(input,init);
 };
 try{
  const reply=await ask(savedSeriesRequest,null);
  assert.match(reply,/Mediana = 41\b/);assert.match(reply,/valor central/);
  assert.ok(reply.includes(quote)&&reply.includes(url));
  assert.deepEqual(calls.map(c=>c.tools[0].type),["code_interpreter","browser_search"]);
  const command=calls[0].messages[0].content;
  assert.ok(command.endsWith('xs = [13,27,41,53,91]\nprint(json.dumps({"median": statistics.median(xs)}))'));
  assert.doesNotMatch(command,/serie de control|guardada|Groq Docs/i);
  assert.doesNotMatch(JSON.stringify(calls[1].messages),/serie|guardada|control|13|27|41|53|91/i);
  assert.deepEqual(calls.map(c=>c.model),[large,large]);
 }finally{globalThis.fetch=original}
});
test("wrong result never starts a search; ambiguous memory sends nothing",async()=>{
 notes=[{kind:"note",note:"serie de control = 13, 27, 41, 53, 91"}];
 assert.match(await ask(savedSeriesRequest,runPython("42")),/No pude confirmar/);
 assert.equal(calls.length,1);
 notes.push({kind:"note",note:"serie de control = 3, 5"});
 assert.match(await ask(savedSeriesRequest,null),/única nota/);assert.equal(calls.length,1);
});