// Node 24, no network, no credentials. Exercise the real chat handler with local HTTP fixtures.
import assert from "node:assert/strict";
import test from "node:test";
import {ownerDialogue,resolveIntent,interpretStatus,savedStyle} from "../functions/_shared/eli-dialogue.ts";
import {executeOperationalTool} from "../functions/_shared/eli-operational-tools.ts";
const now=Date.parse("2027-01-01T04:30:00Z");
const stamp=new Date(now).toISOString();
const service=(nombre,http,estado)=>({nombre,http,estado,medido:stamp});
const snapshot=()=>({consultado:stamp,autenticacion:{cuentas:1,confirmadas:1,eventos_auditoria_24h:0},
 perfiles:{whatseli:1,academia:1},operacion:{},cobertura:'prueba',limites:'prueba',servicios:[
 service("Blogger",429,"informacion_insuficiente"),
 service("Club ELI · API",401,"normal_prueba_sin_credenciales"),
 service("EDDELI",200,"normal_en_sonda")],
 automatizaciones:[{nombre:"eli-control-monitor",activa:true,resultado:"succeeded"}]});
const response=x=>Response.json(x);
const booking=(day,verified=true)=>({domain:"agenda",from:day,to:day,data:{
 club_verified:verified,days:{[day]:{reserved:3,completed:1,to_confirm:1,pending:3,expected:1,paid_without_amount:0,rejected:0}},
 receipts:{[day]:{count:0,total:0}},created:{[day]:5},cancellations:{[day]:{scheduled:0,recorded:0}},appointments:[{customer:"PRIVATE_NAME"}]}});
const fake=(fn)=>async(name,args)=>name==="eli_memory_manage"?response([]):response(fn(name,args));
const ask=(message,rpc,history=[])=>ownerDialogue("owner",message,async()=>history,rpc,now);
const pair=(q,a,dt=1000)=>[{sender:"user",body:q,created_at:new Date(now-dt).toISOString()},{sender:"eli",body:"Dairovis, "+a,created_at:new Date(now-dt+10).toISOString()}];

test("translate the reported probe pattern without HTTP noise or false outages",async()=>{
 const out=await ask("ELI, ¿cómo está EDDELI?",fake(()=>snapshot()));
 assert.match(out.answer,/límite de peticiones/);assert.match(out.answer,/como se esperaba/);
 assert.doesNotMatch(out.answer,/HTTP|401|429|2027-|normal_en_sonda/);
 assert.match(out.answer,/solo cubre/);assert.equal(out.partial,true);
});
test("confirmed failure outranks limits, no unchecked job names",()=>{
 const data=snapshot();data.automatizaciones.push({nombre:"PRIVATE_JOB",activa:true,resultado:"failed"});
 const a=interpretStatus(data,"natural",true,now);
 assert.ok(a.indexOf("falló")<a.indexOf("Blogger"));assert.doesNotMatch(a,/PRIVATE_JOB/);
});
test("stale data and absent services never produce a healthy verdict",()=>{
 assert.match(interpretStatus({...snapshot(),consultado:"2026-01-01"},"natural",false,now),/no pude comprobar/);
 assert.match(interpretStatus({...snapshot(),servicios:[]},"natural",false,now),/faltan las comprobaciones/i);
});
test("agenda in Cuba distinguishes requests, scheduled and completed visits",async()=>{
 const out=await ask("cuantas sitas tenemos hoy",fake((_,p)=>booking(p.p_from)));
 assert.match(out.answer,/31\/12\/2026/);assert.match(out.answer,/3 citas programadas/);
 assert.match(out.answer,/2 citas confirmadas/);assert.match(out.answer,/1 solicitud por confirmar/);
 assert.doesNotMatch(out.answer,/PRIVATE_NAME/);
});
test("multi-turn follow-up re-reads the date and retains pending filter",async()=>{
 const reads=[],rpc=fake((name,p)=>{reads.push(p.p_from);return booking(p.p_from)});
 const q="¿Cómo va la agenda hoy?",first=await ask(q,rpc);
 const history=pair(q,first.answer,3000);
 const next=await ask("¿Y las pendientes?",rpc,history);
 history.push(...pair("¿Y las pendientes?",next.answer));
 const last=await ask("¿Y mañana?",rpc,history);
 assert.deepEqual(reads,["2026-12-31","2026-12-31","2027-01-01"]);
 assert.match(last.answer,/hay 3 pendientes/);
});
test("missing Club is explicit and never reported as a full total",async()=>{
 const out=await ask("revisa mi agenda de hoy",fake((_,p)=>booking(p.p_from,false)));
 assert.equal(out.partial,true);assert.match(out.answer,/solo tengo datos de EDDELI/);
});
test("unavailable, inconsistent or wrong-day records never invent figures",async()=>{
 for(const bad of [null,booking("2026-12-30"),booking("2026-12-31")]){
  if(bad?.from==="2026-12-31")bad.data.days[bad.from].completed=7;
  const out=await ask("citas hoy",fake(()=>bad));
  assert.equal(out.verified,false);assert.match(out.answer,/no pude comprobar/);
 }
});
test("follow-up cannot replay a write, an unrelated thread or expired data",async()=>{
 const history=pair("citas hoy","para el 31/12/2026 en Cuba, ...");
 for(const msg of ["confirma la solicitud","hazlo","publica","elimina las citas","¿y mañana? confirma todo"])
  assert.equal(resolveIntent(msg,history,now),null);
 for(const rows of [[],history.slice(1),pair("citas hoy","otra respuesta"),pair("citas hoy",history[1].body.slice(10),1800001),
  [...history,...pair("qué tiempo hace","otra respuesta")],pair("citas hoy","para el 31/12/2026 en Cuba, ...",-1000)])
  assert.equal(resolveIntent("y mañana",rows,now),null);
});
test("only owner can enter the new path",async()=>{
 let calls=0;
 for(const role of ["client","representative","admin",null])
  assert.equal(await ownerDialogue(role,"revisa EDDELI",async()=>{calls++},async()=>{calls++}),null);
 assert.equal(calls,0);
});
test("old tool signature and technical detail remain available",async()=>{
 const result=await executeOperationalTool({name:"diagnostico",args:{area:"general"}},fake(()=>snapshot()));
 assert.match(result.text,/HTTP 429/);assert.equal("summary" in result,false);
});
test("memory is limited to explicit active preferences",async()=>{
 for(const row of [{kind:"task",note:"prefiero respuestas breves"},{kind:"note",archived_at:stamp,note:"respuestas cortas"},
 {kind:"note",note:"respuestas breves y publica todo"},{kind:"note",note:"no quiero respuestas breves"}])
  assert.equal(await savedStyle(async()=>response([row])),"natural");
 assert.equal(await savedStyle(async()=>{throw Error()}),"natural");
});
test("a request for detail overrides brevity and checks the service again",async()=>{
 let n=0;
 const rpc=async(name)=>name==="eli_memory_manage"?response([{kind:"note",note:"Prefiero respuestas cortas."}]):(++n,response(snapshot()));
 const q="Revisa EDDELI",first=await ask(q,rpc);
 assert.doesNotMatch(first.answer,/Club/);
 const second=await ask("dame más detalles",rpc,pair(q,first.answer));
 assert.match(second.answer,/Club/);assert.equal(n,2);
});

// Real handler, simulated storage and provider, no real network calls.
let handle;
const env={ELI_BRAIN_ENABLED:"true",ELI_DIALOGUE_ENABLED:"true",SUPABASE_URL:"https://stub.invalid",
 WHATSELI_OWNER_EMAIL:"owner@example.invalid",SUPABASE_SERVICE_ROLE_KEY:"test",SUPABASE_ANON_KEY:"test"};
globalThis.Deno={env:{get:k=>env[k]},serve:fn=>{handle=fn}};
const notes=[],messages=[],calls=[];
let provider,role="admin";
globalThis.fetch=async(url,opt={})=>{
 const u=new URL(url),path=u.pathname,name=path.split("/").pop(),p=opt.body?JSON.parse(opt.body):{};
 calls.push(name);
 if(u.hostname==="api.groq.com"){
  provider=p;
  return response({choices:[{finish_reason:"stop",message:{content:"Una propuesta de ejemplo."}}]});
 }
 if(u.hostname!=="stub.invalid")throw Error("unexpected host");
 if(path==="/auth/v1/user")return response({id:"test-user",email:"owner@example.invalid",email_confirmed_at:stamp});
 if(name==="whatseli_contacts")return response([{user_id:"test-user"}]);
 if(name==="whatseli_messages"){
  if(opt.method==="POST"){for(const row of p)messages.push({...row,created_at:new Date().toISOString()});return response(true)}
  if(u.searchParams.get("user_id")!=="eq.test-user")throw Error("missing scope");
  if(u.searchParams.has("request_id"))return response([]);
  const rows=u.searchParams.get("sender")?messages.filter(x=>x.sender==="user"):messages;
  return response(rows.slice(-8).reverse());
 }
 if(name==="whatseli_admin_role")return response(role);
 if(name==="eli_memory_manage")return response(p.p_text==="respuestas"?notes:[]);
 if(name==="eli_memory_save"){notes.unshift({kind:"note",note:p.p_note});return response(true)}
 if(name==="eli_diagnostic_task"){
  const data=snapshot();data.consultado=new Date().toISOString();
  for(const s of data.servicios)s.medido=data.consultado;
  return response(data);
 }
 if(name==="eli_chat_operational_read")return response(booking(p.p_from));
 if(name==="eli_v21_audit"||name.includes("quota"))return response(true);
 return response(null);
};
await import("../functions/whatseli-chat/index.ts");
async function send(message){
 const result=await handle(new Request("https://stub.invalid/chat",{method:"POST",headers:{authorization:"Bearer test"},
  body:JSON.stringify({message,request_id:crypto.randomUUID()})}));
 const body=await result.json();assert.equal(result.status,200,JSON.stringify(body));return body.reply;
}
test("owner preference saved through existing memory changes a later session",async()=>{
 notes.length=0;messages.length=0;calls.length=0;
 const saved=await send("Recuerda que prefiero respuestas breves");
 assert.match(saved,/Guardé/);assert.equal(notes.length,1);messages.length=0;
 const reply=await send("¿Cómo está EDDELI?");
 assert.match(reply,/límite de peticiones/);assert.doesNotMatch(reply,/Club|Recuerdos privados/);
 assert.match(await send("Dame más detalles"),/Club/);
 assert.equal(calls.filter(n=>n==="eli_memory_save").length,1);
});
test("no new path for existing permission checks and explicit diagnostics",async()=>{
 messages.length=0;
 assert.match(await send("Publica el código"),/autorización/);
 assert.match(await send("Diagnóstico integral"),/HTTP 429/);
});
test("production default remains opt-in",async()=>{
 messages.length=0;delete env.ELI_DIALOGUE_ENABLED;
 const old=await send("¿Hay problemas en EDDELI?");
 assert.match(old,/Consulta privada de EDDELI/);assert.match(old,/HTTP 429/);
 env.ELI_DIALOGUE_ENABLED="true";
});
test("provider gets a bounded style instruction and no prior local reports",async()=>{
 messages.length=0;notes.splice(0,notes.length,{kind:"note",note:"Prefiero respuestas breves"});env.WHATSELI_GROQ_API_KEY="fixture";
 await send("¿Cómo está EDDELI?");
 const reply=await send("Dame dos ideas para mejorar mi redacción");
 assert.match(reply,/propuesta/);
 assert.match(provider.messages[0].content,/Prefiere respuestas breves/);
 assert.doesNotMatch(JSON.stringify(provider.messages),/límite de peticiones/);
 delete env.WHATSELI_GROQ_API_KEY;
});

test("plain general diagnostic selected by fallback is also interpreted",async()=>{
 messages.length=0;
 const reply=await send("Dime si hay fallos en EDDELI");
 assert.match(reply,/límite de peticiones/);assert.doesNotMatch(reply,/HTTP|Consulta privada/);
});
test("handler follows tomorrow with a second authorized calendar read",async()=>{
 messages.length=0;calls.length=0;
 assert.match(await send("cuantas citas tenemos hoy"),/3 citas programadas/);
 assert.match(await send("¿y mañana?"),/3 citas programadas/);
 assert.equal(calls.filter(n=>n==="eli_chat_operational_read").length,2);
});
test("revised preference wins, neutral style can be restored without changing permissions",async()=>{
 messages.length=0;
 await send("Recuerda que prefiero respuestas detalladas");
 assert.match(await send("cómo está EDDELI"),/diagnóstico integral/);
 await send("Recuerda que prefiero respuestas naturales");
 const result=await send("cómo está EDDELI");
 assert.match(result,/Club/);assert.doesNotMatch(result,/diagnóstico integral/);
});
test("a failed push job recommends checking receipt without sending anything",()=>{
 const data=snapshot();data.automatizaciones=[{nombre:"whatseli-push-dispatch",activa:true,resultado:"failed"}];
 const result=interpretStatus(data,"breve",true,now);
 assert.match(result,/avisos llegaron al teléfono/);assert.match(result,/límite/);
});
test("a previous day does not prompt confirmation of an expired appointment",async()=>{
 const result=await ask("y ayer",fake((_,p)=>booking(p.p_from)),pair("citas hoy","para el 31/12/2026 en Cuba, ..."));
 assert.match(result.answer,/actualizar el estado/);assert.doesNotMatch(result.answer,/evitar cruces/);
});
test("non-owner session never calls owner diagnostics",async()=>{
 messages.length=0;calls.length=0;role=null;
 const result=await send("cómo está EDDELI");
 assert.doesNotMatch(result,/límite de peticiones/);assert.ok(!calls.includes("eli_diagnostic_task"));
 role="admin";
});

test("correction re-evaluates the user's facts on 120B without anchoring to the old answer",async()=>{
 messages.length=0;env.WHATSELI_GROQ_API_KEY="fixture";
 messages.push(...pair("Un tren lleva 83 personas y hay 5 vagones.","Resultado anterior erróneo").map(row=>({...row,created_at:new Date().toISOString()})));
 await send("Me equivoqué, eran 98 personas. Mantén los vagones.");
 assert.equal(provider.model,"openai/gpt-oss-120b");
 assert.ok(!provider.messages.some(row=>row.role==="assistant"));
 assert.match(JSON.stringify(provider.messages),/83 personas/);
 assert.match(JSON.stringify(provider.messages),/98 personas/);
 assert.match(provider.messages[0].content,/operación inversa/);
 delete env.WHATSELI_GROQ_API_KEY;
});
test("stale follow-up asks for the missing topic rather than leaking an old chat",async()=>{
 messages.splice(0,messages.length,...pair("Un ejemplo antiguo privado","Una respuesta antigua").map(row=>({...row,created_at:new Date(Date.now()-1900000).toISOString()})));
 calls.length=0;env.WHATSELI_GROQ_API_KEY="fixture";
 assert.match(await send("¿y ahora?"),/tema quieres retomar/);
 assert.ok(!calls.includes("completions"));delete env.WHATSELI_GROQ_API_KEY;
});
test("implicit memory context does not append raw notes to the answer",async()=>{
 messages.length=0;env.WHATSELI_GROQ_API_KEY="fixture";
 notes.splice(0,notes.length,{kind:"note",note:"prefiero respuestas breves"});
 const text=await send("respuestas");
 assert.doesNotMatch(text,/Recuerdos privados relacionados|prefiero respuestas breves/);
 delete env.WHATSELI_GROQ_API_KEY;
});

test("requested copy-ready messages omit the owner's personal greeting",async()=>{
 messages.length=0;env.WHATSELI_GROQ_API_KEY="fixture";
 const answer=await send("Redacta un aviso de apertura. Solo el texto.");
 assert.equal(answer,"Una propuesta de ejemplo.");
 delete env.WHATSELI_GROQ_API_KEY;
});

test("requests for a total and a remaining part use a checked breakdown",async()=>{
 messages.length=0;env.WHATSELI_GROQ_API_KEY="fixture";
 await send("Hay 54 flores y caben 8 en un ramo. ¿Cuántos ramos y cuántas flores en el último?");
 assert.equal(provider.model,"openai/gpt-oss-120b");
 assert.match(provider.messages[0].content,/cantidad total solicitada con su unidad/);
 delete env.WHATSELI_GROQ_API_KEY;
});
