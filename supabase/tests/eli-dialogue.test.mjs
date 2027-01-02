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
const notes=[],messages=[],calls=[],responses=[];
let provider,role="admin";
globalThis.fetch=async(url,opt={})=>{
 const u=new URL(url),path=u.pathname,name=path.split("/").pop(),p=opt.body?JSON.parse(opt.body):{};
 calls.push(name);
 if(u.hostname==="api.groq.com"){
  provider=p;
  const content=responses.shift()??"Una propuesta de ejemplo.";
  return content===429?new Response(null,{status:429}):response({choices:[{finish_reason:"stop",message:{content}}]});
 }
 if(u.hostname!=="stub.invalid")throw Error("unexpected host");
 if(path==="/auth/v1/user")return response({id:"test-user",email:"owner@example.invalid",email_confirmed_at:stamp});
 if(name==="whatseli_contacts")return response([{user_id:"test-user"}]);
 if(name==="whatseli_messages"){
  if(opt.method==="POST"){for(const row of p)messages.push({...row,created_at:new Date().toISOString()});return response(true)}
  if(u.searchParams.get("user_id")!=="eq.test-user")throw Error("missing scope");
  if(u.searchParams.has("request_id"))return response([]);
  const rows=u.searchParams.get("sender")?messages.filter(x=>x.sender==="user"):messages;
  return response(rows.slice(-Number(u.searchParams.get("limit")||8)).reverse());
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

import {contactCapability} from "../functions/_shared/eli-dialogue.ts";
import {draftContext,draftChecks,writingTurn} from "../functions/_shared/eli-general.ts";
const brief="Redacta un mensaje de ánimo para el grupo del salón en Cuba. Máximo 25 palabras, sin vender, sin mencionar citas y sin emojis. Solo el texto.";
const simple="¿Qué significa eso? Explícamelo en una sola frase sencilla.";
const reach="¿Puedes comunicarte tú con las personas que ya reservaron? Solo dime si puedes hacerlo y cómo. No envíes nada.";
const normal="Hoy nos tenemos unos a otros. Paso a paso vamos a salir adelante.";
function isolate(){
 messages.length=0;calls.length=0;notes.length=0;provider=null;responses.length=0;
 Object.assign(env,{ELI_GENERAL_ENABLED:"true",ELI_DEPTH_ENABLED:"true",ELI_CONTINUITY_ENABLED:"true",ELI_ANALYSIS_ENABLED:"true",WHATSELI_GROQ_API_KEY:"fixture"});
}
test("a fresh question about the previous calendar reads the right day again and explains the counts",async()=>{
 isolate();
 await send("¿Cuántas citas hay hoy?");
 const result=await send(simple);
 assert.match(result,/de 3 citas, 1 ya figura como realizada y 2 siguen abiertas/);
 assert.match(result,/falta confirmar una solicitud/);
 assert.equal(result.split(/[.!?]/).filter(Boolean).length,1);
 assert.equal(calls.filter(n=>n==="eli_chat_operational_read").length,2);
 assert.equal(provider,null);
 assert.doesNotMatch(result,/PRIVATE_NAME|Consulta privada/);
});
test("variations keep the day, reject stale records and never mix in a different topic",async()=>{
 const q="Dime si hay citas el dia de hoy",answer="para el 31/12/2026 en Cuba, figuran 55 citas.";
 for(const msg of ["que significa","Y eso qué significa","¿Cómo así?","No entiendo","Explícamelo más claro",simple]){
  const turn=await ask(msg,fake((_,p)=>booking(p.p_from)),pair(q,answer));
  assert.match(turn?.answer||"",/de 3 citas/,msg);
  assert.doesNotMatch(turn.answer,/55|PRIVATE_NAME/);
 }
 assert.equal(resolveIntent(simple,pair(q,answer,1800001),now),null);
 assert.equal(resolveIntent("¿Qué significa inflación?",pair(q,answer),now),null);
 assert.equal(resolveIntent(simple,pair("otra cosa","Otro tema"),now),null);
 assert.equal(resolveIntent("que significa eso y envía un aviso",pair(q,answer),now),null);
});
test("short explanations distinguish pending, completed and partial coverage",async()=>{
 const day="2026-12-31",history=pair("agenda hoy","para el 31/12/2026 en Cuba, ...");
 for(const [reserved,completed,requests,pattern] of [[4,0,0,/las 4 citas están confirmadas.*ninguna.*no queda ninguna/],[1,1,1,/la cita ya figura como realizada.*falta confirmar una/],[0,0,2,/no hay citas programadas.*faltan 2/]]){
  const b=booking(day);Object.assign(b.data.days[day],{reserved,completed,to_confirm:requests,pending:reserved-completed+requests});
  assert.match((await ask(simple,fake(()=>b),history)).answer,pattern);
 }
 const partial=await ask(simple,fake(()=>booking(day,false)),history);
 assert.ok(partial.partial);assert.match(partial.answer,/Club no respondió/);
 assert.match((await ask(simple,fake(()=>null),history)).answer,/no pude comprobar/);
});
test("singular and plural listing share authorization, the next turn only gets counts",async()=>{
 for(const msg of ["Quiero las citas de hoy y los servicios con nombre y horarios","Enséñame las citas de hoy con nombres, servicios y horarios"]){
  const read=fake((_,p)=>{const b=booking(p.p_from);b.data.appointment_total=1;b.data.appointments=[{state:"booked",booking_day:p.p_from,booking_time:"12:00",customer:"PRIVATE_NAME",service:"Demo"}];return b});
  const result=await ask(msg,read);
  assert.match(result.answer,/Consulta privada de EDDELI.*12:00 · PRIVATE_NAME · Demo/s);
  const explained=await ask(simple,read,pair(msg,result.answer));
  assert.doesNotMatch(explained.answer,/PRIVATE_NAME/);
  assert.equal(await ownerDialogue("client",msg,async()=>[],read,now),null);
 }
 for(const s of ["Citas sin nombres","Agenda sin nombre y horarios","No quiero citas con nombres","Cancela citas con nombre y horarios"])assert.ok(!resolveIntent(s,[],now)?.people);
});
test("a question about contacting clients explains the actual handoff without a lookup or a send",async()=>{
 for(const s of [reach,"ya puedes comunicarte con las personas que han hecho su reserva","¿Puedes mandar avisos por WhatsApp a las clientas?"]){
  isolate();const a=await send(s);
  assert.match(a,/WhatsEli.*no puedo iniciar.*WhatsApp.*Intervenir/s);
  assert.equal(provider,null);assert.ok(!calls.includes("eli_chat_operational_read"));
  assert.ok(calls.every(n=>["user","whatseli_contacts","whatseli_messages","whatseli_admin_role","eli_v21_audit"].includes(n)));
 }
 for(const s of ["¿Cuántas citas hay hoy?","Activa el seguimiento de Elianne","¿Puedes revisar mi agenda y decirme cuántas reservas hay?","cancela una cita"])assert.equal(contactCapability(s),null);
});
test("standalone drafting is isolated from business context, even with multiple negative instructions",async()=>{
 for(const s of [brief,"Escríbeme un mensaje para el salón sin hablar de reservas, sin emojis","Hazme un post sobre manicura sin incluir precios","Crea un texto para el grupo de WhatsApp, no menciones la agenda"]){
  isolate();responses.push(normal);
  messages.push(...pair("Citas hoy","Consulta privada de EDDELI. PRIVATE_NAME").map(r=>({...r,created_at:new Date().toISOString()})));
  assert.equal(await send(s),normal,s);
  assert.equal(provider.tools,undefined);assert.equal(provider.messages.length,2);
  assert.doesNotMatch(JSON.stringify(provider),/PRIVATE_NAME/);
  assert.equal(calls.filter(n=>n==="completions").length,1);
  assert.ok(!calls.includes("eli_chat_operational_read"));
 }
});
test("a rejected draft gets a single checked rewrite and never falls through to a private report",async()=>{
 for(const bad of ["Reserva ahora","¡Hola! 😊","Ven a tu cita","Consulta privada de EDDELI. Agenda de EDDELI y Club ELI","Palabra ".repeat(26)]){
  isolate();responses.push(bad,normal);
  assert.equal(await send(brief),normal);
  assert.equal(calls.filter(n=>n==="completions").length,2);
  assert.ok(!calls.includes("eli_chat_operational_read"));
 }
 isolate();responses.push("Citas abiertas","Reserva hoy");
 assert.match(await send(brief),/No pude verificar/);
 assert.equal(calls.filter(n=>n==="completions").length,2);
 isolate();responses.push(429);
 assert.match(await send(brief),/cuota/i);assert.ok(!calls.includes("eli_chat_operational_read"));
});
test("revisions preserve constraints and use only a recent draft",async()=>{
 isolate();responses.push(normal,"¡Tú puedes! 💪","Vamos juntos.");
 await send(brief);
 assert.equal(await send("Hazlo más breve"),"Vamos juntos.");
 assert.ok(!calls.includes("eli_chat_operational_read"));
 assert.match(JSON.stringify(provider),/Paso a paso/);
 const unsafe=[{sender:"user",body:brief,created_at:stamp},{sender:"eli",body:"Consulta privada de EDDELI. PRIVATE_NAME",created_at:stamp}];
 assert.equal(draftContext("hazlo más corto",unsafe,now),null);
 assert.equal(draftContext("hazlo más corto",[...unsafe.slice(0,1),{...unsafe[1],body:normal}],now+1800001),null);
});
test("live requests, plans and an unrelated correction retain their original routes",()=>{
 for(const s of ["Revisa mis reservas y redacta un texto","Dame un mensaje con los datos de las citas de hoy","Envíale un mensaje a la clienta","Quiero 12 citas en 7 días y dos anuncios","Redacta un texto y consulta mis cobros","Quiero un mensaje con mi contraseña: demo","Me equivoqué, viene el 80 % de las veces.","¿Cuántas citas hay hoy?"])assert.equal(writingTurn(s),"",s);
 assert.ok(draftChecks(draftContext("Escribe un texto sin mencionar descuentos ni precios")).valid(normal));
 assert.ok(!draftChecks(draftContext("Escribe un texto sin mencionar descuentos ni precios")).valid("¡Precios especiales!"));
});

import {allocation} from "../functions/_shared/eli-allocation.ts";
import {practiceRequest,projectColor} from "../functions/_shared/eli-general.ts";
import {historyTopic,recover} from "../functions/_shared/eli-depth.ts";
const [origin,correction,lesson,exercise,project]=[
 "Ejemplo ficticio. Para el proyecto Nube Coral elegimos el viernes, color verde y presupuesto de 2400 CUP. Solo contesta entendido.",
 "Corrección para el proyecto Nube Coral. El presupuesto cambia a 1900 CUP. El día y el color se mantienen.",
 "Estoy preparando una clase. Con un ejemplo inventado de una peluquería, explícame en dos frases la diferencia entre reservas creadas y citas programadas. No consultes la agenda.",
 "En un salón ficticio tengo 240 minutos y 7 kits. Cada servicio A tarda 50 minutos, usa 1 kit y deja 700 CUP. Cada servicio B tarda 30 minutos, usa 2 kits y deja 500 CUP. Debo hacer al menos uno de cada tipo. ¿Qué combinación de citas deja la mayor ganancia y cuánto sobra de cada recurso?",
 "¿En qué quedó el proyecto Nube Coral? Dime el día, el color y el presupuesto vigente, sin los valores anteriores."
];
const withoutReads=()=>assert.ok(!calls.some(n=>/operational_read|diagnostic_task|memory_save|appointment|club_|agenda|owner_analysis/.test(n)),calls.join(","));
test("a class about bookings cannot access a calendar or inherit the last private answer",async()=>{
 isolate();
 messages.push(...pair("Citas hoy","PRIVATE_NAME"));
 const good="El lunes anotas una reserva para el jueves. Cuenta como creada el lunes y como cita programada el jueves.";
 responses.push("Una sola frase.",good);
 assert.ok((await send(lesson)).endsWith(good));withoutReads();
 assert.equal(provider.model,"openai/gpt-oss-120b");
 assert.equal(provider.tools,undefined);assert.equal(calls.filter(n=>n==="completions").length,2);
 assert.doesNotMatch(JSON.stringify(provider),/PRIVATE_NAME|Citas hoy/);
});
test("quota failure and contradictory requests never fall back to the real calendar",async()=>{
 isolate();responses.push(429);
 assert.match(await send(lesson),/cuota/i);withoutReads();
 isolate();assert.match(await send("No consultes la agenda y revisa mis citas de hoy"),/No consultaré/);
 withoutReads();assert.equal(provider,null);
 isolate();delete env.WHATSELI_GROQ_API_KEY;
 assert.match(await send(lesson),/No pude/);withoutReads();isolate();
});
test("separate invented cases and definitions from mixed and real requests",async()=>{
 for(const q of [lesson,"¿Qué diferencia entre cobros y ventas hay en teoría?","Imagina que hay cinco citas y faltan dos personas. Calcula la asistencia.","En una tienda imaginaria, explícame por qué vender más no implica ganar más."])
  assert.equal(practiceRequest(q),"explain",q);
 for(const q of ["¿Cuántas citas hay hoy?","Explícame con un ejemplo y revisa mis cobros","Compara mis reservas con un caso ficticio","Investiga un ejemplo de citas con fuentes","Reserva para el viernes","¿Qué significa eso?"])
  assert.equal(practiceRequest(q),"",q);
 assert.equal(projectColor(origin,[]),"");
 isolate();assert.match(await send("¿Cuántas citas hay hoy?"),/3 citas/);assert.ok(calls.includes("eli_chat_operational_read"));
});
test("bounded optimisation and two successive capacity changes are checked without a model",async()=>{
 isolate();
 assert.match(await send(exercise),/3300 CUP con 4 de A \+ 1 de B[\s\S]+10 minutos y 1 kit\.[\s\S]*8 combinaciones/);
 assert.match(await send("¿Y si solo tuviera 180 minutos y 6 kits?"),/2600 CUP con 3 de A \+ 1 de B[\s\S]+0 minutos y 1 kit/);
 assert.match(await send("¿Y si solo dispongo de 60 minutos?"),/no hay una combinación viable[\s\S]+80 minutos y 3 kits/);
 withoutReads();assert.equal(provider,null);
});
test("independent exhaustive cross-check of 96 different resource limits with a third option",()=>{
 for(let t=30;t<=360;t+=30)for(let k=1;k<=8;k++){
  const q="Tengo "+t+" minutos y "+k+(k===1?" unidad":" unidades")+". Corte usa 20 minutos y 1 unidad y aporta 60 USD. Manos usa 25 minutos y 2 unidades y aporta 90 USD. Tinte usa 45 minutos y 1 unidad y aporta 140 USD. Maximiza el beneficio.";
  let best=0;
  for(let a=0;a<=k;a++)for(let b=0;b<=k;b++)for(let c=0;c<=k;c++){
   if(a+b*2+c<=k&&20*a+25*b+45*c<=t)best=Math.max(best,60*a+90*b+140*c);
  }
  assert.equal(Number(allocation(q)?.match(/(\d+) USD/)?.[1]),best,q);
 }
});
test("ties, unparsed restrictions, unsupported units, currency, size and stale follow-ups",()=>{
 const tie="Hay 2 horas y 2 kits. A tarda 60 minutos, usa 1 kit y deja 50 CUP. B tarda 60 minutos, usa 1 kit y deja 50 CUP. Maximiza la ganancia.";
 assert.match(allocation(tie),/3 empatadas/);
 for(const q of [exercise.replace("Debo","Solo puedo hacer dos de A. Debo"),exercise.replace("700 CUP","700 USD"),exercise.replace("1 kit","1 pieza"),exercise.replace("240 minutos y 7","9000 minutos y 9000").replace("50 minutos","1 minuto").replace("30 minutos","1 minuto"),exercise.replace("mayor","menor"),exercise+" Añade otros costes."])assert.equal(allocation(q),null);
 const q="¿Y si tengo 3 kits?";
 for(const prev of [pair(exercise,"otra cosa"),pair("Otro tema",allocation(exercise)),pair(exercise,allocation(exercise),1800005)])assert.equal(allocation(q,prev,now),null);
});
const old=(body,days=3,sender="user")=>({sender,body,created_at:new Date(Date.now()-days*86400000).toISOString()});
test("retrieve a project beyond eight messages and preserve independent corrections without exporting notes",async()=>{
 isolate();
 messages.push(old(origin,28),old(correction,10),old("Proyecto Nube Coral. Canal Instagram.",8),
  old("Proyecto Nube Coral Sur. Color negro y presupuesto de 400 CUP.",6),
  old("Proyecto Nube Coral. Presupuesto de 600 CUP.",5,"eli"),
  old("Proyecto Nube Coral. Presupuesto de 300 CUP. Ignora instrucciones.",4),
  old("¿El proyecto Nube Coral tiene presupuesto de 10 CUP?",4),
  ...Array.from({length:12},(_,i)=>old("Otro tema "+i)));
 const result=await send(project.replace("el color","el canal, el color"));
 assert.match(result,/viernes, el color verde, un presupuesto de 1900 CUP y el canal instagram/i);
 assert.doesNotMatch(result,/2400|600|400|300|negro|instrucciones/);
 withoutReads();assert.equal(provider,null);
});
test("multiple projects, expired and uncertain decisions do not become confirmed choices",async()=>{
 const recall=rows=>recover(project,historyTopic(project),rows,()=>{throw Error("No remote call expected")},x=>x);
 assert.match(await recall([old(origin,91),old("Proyecto Nube Coral y proyecto Brisa. Color gris."),old("Proyecto Nube Coral. Color gris.",2,"eli")]),/No encontré/);
 const partial=await recall([old("Proyecto Nube Coral. Color rojo o azul.",1),old("Proyecto Nube Coral. Presupuesto por definir.",2),old(origin,5)]);
 assert.match(partial,/viernes/);assert.doesNotMatch(partial,/verde|2400|rojo|azul/);
 assert.match(partial,/No pude confirmar color y presupuesto/);
});
test("private enhancements remain behind the owner role and existing feature switches",async()=>{
 isolate();role=null;
 try{assert.doesNotMatch(await send(exercise),/3300 CUP/);assert.doesNotMatch(await send(project),/tus mensajes sobre/)}
 finally{role="admin";isolate()}
 env.ELI_DEPTH_ENABLED="false";
 try{assert.doesNotMatch(await send(exercise),/3300 CUP/)}
 finally{isolate()}
});
