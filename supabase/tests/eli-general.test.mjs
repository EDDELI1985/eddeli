import test from "node:test";
import assert from "node:assert/strict";
import { openReasoning,creativePlan,weeklyRequest,needsStrategy,readyText,secretText,wordLimit,fitsWords } from "../functions/_shared/eli-general.ts";
globalThis.Deno={env:{get:()=>undefined}};
const {ownerReasoning}=await import("../functions/_shared/eli-v25-engine.ts");
test("explanations and ideas do not call the Club, Academy or calendar",()=>{
 for(const q of ["¿Qué beneficios tiene aprender otro idioma?","Explícame el problema de la inflación con un ejemplo","Quiero aprender a crear un curso","Hazme un curso rápido de ventas","¿Cuáles son los beneficios de ahorrar energía?","Dame ideas para reducir las cancelaciones","Escríbeme un mensaje para atraer reservas"])
  assert.equal(openReasoning(q,true),true,q);
});
test("operational questions and mixed requests retain authenticated tools",()=>{
 for(const q of ["¿Qué beneficios tengo en el Club?","¿Qué citas tengo mañana?","Explícame mis ingresos","¿Hay problemas en WhatsEli?","¿Qué cursos hay en la Academia?","Revisa mis reservas y dame ideas","mi agenda","cuántos pagos hubo","publica el mensaje en Instagram","¿Qué horarios tengo libres?"])
  assert.equal(openReasoning(q,true),false,q);
});
test("prices and ambiguous account questions stay eligible for authenticated tools even without keyword fallback",()=>{
 for(const q of ["¿Cuánto vale un corte de pelo?","¿Cuánto me costaría la manicura?","dime mi saldo","¿Qué tengo en mi cuenta?","¿Cómo va mi negocio?"])assert.equal(openReasoning(q,false),false,q);
});
test("a self-contained quantity question is not a request for technical diagnostics",()=>{
 assert.ok(openReasoning("Explícame el problema con un ejemplo sencillo. Una caja lleva 6 libros. Para transportar 37 libros, ¿cuántas cajas necesito como mínimo y por qué?",true));
 for(const q of ["¿Cuántas reservas hicieron?","Explícame cuántos cursos hay","¿Cuántas incidencias hubo?"])assert.equal(openReasoning(q,true),false);
});
test("a study plan differs from a registered operational task",()=>{
 assert.ok(creativePlan("Crea un plan de estudio para aprender italiano"));
 for(const q of ["Crea un plan para revisar WhatsEli","Prepara una tarea de lectura","Organiza un plan de marketing y revisa la agenda","Crea un plan para investigar la academia"])assert.ok(!creativePlan(q));
});
test("weekly goals in natural language cannot silently discard incompatible limits",()=>{
 for(const q of ["Me gustaría conseguir 12 citas en una semana","¿Me ayudas a lograr 12 reservas en los próximos siete días?","Necesito 12 turnos en 7 días"])assert.equal(weeklyRequest(q),12,q);
 for(const q of ["Ya tengo 12 citas en una semana","Quiero 12 citas en 3 días","Quiero 12 citas en una semana excepto el martes","No quiero 12 citas en una semana","Necesito 12 reservas en una semana y 34 en otra","Confirma 12 citas en una semana"])assert.equal(weeklyRequest(q),null,q);
});
test("a short correction needs the last fresh owner plan",()=>{
 const now=Date.now(), pair=["Me gustaría conseguir 12 citas en una semana","Dairovis, para tu meta de 12 reservas nuevas en los próximos siete días, distribuiría el objetivo así"].map((body,i)=>({body,sender:i?"eli":"user",created_at:new Date(now-300+i).toISOString()}));
 const q="¿Y si fueran 18?";
 assert.equal(weeklyRequest(q,pair,now),18);
 assert.equal(weeklyRequest(q,pair,now+1801000),null);
 assert.equal(weeklyRequest(q,pair.slice(1),now),null);
 assert.equal(weeklyRequest(q,[pair[0],{...pair[1],body:"Un ejercicio de física"}],now),null);
});
test("advice on poor attendance stays separate from live bookings and drafts",()=>{
 assert.ok(needsStrategy("Últimamente veo pocas clientas, ¿qué puedo hacer sin gastar dinero?"));
 for(const q of ["¿Cuántas citas hay hoy?","Redacta un guion sobre pocas clientas sin gastar","Si vienen pocas clientas revisa mi agenda y dime qué hago","Crea un ejemplo sobre pocas clientas sin gastar"])assert.ok(!needsStrategy(q),q);
 assert.ok(readyText("Más breve, solo el texto"));
 assert.ok(secretText("mi contraseña es abcdef"));
 assert.ok(!secretText("¿Qué es una contraseña segura?"));
});
test("real engine sends no operation tools or unrelated reports on a new topic",async()=>{
 const net=globalThis.fetch;let input;
 globalThis.fetch=async(_,options)=>{input=JSON.parse(options.body);return Response.json({choices:[{finish_reason:"stop",message:{content:"Una explicación sencilla."}}]})};
 const reads=[];const rpc=async n=>{reads.push(n);return Response.json([])};
 try{
  const result=await ownerReasoning("¿Qué beneficios tiene aprender otro idioma?",[{sender:"user",body:"ASUNTO_ANTERIOR"},{sender:"eli",body:"Dairovis, Antes de gastar dinero, averiguaría FRASE_PRIVADA"}],rpc,"fixture",[],[{note:"NOTA_PRIVADA"}],false,()=>{},true,true,true,true);
  assert.match(result,/explicación sencilla/);assert.equal(input.tools,undefined);
  assert.doesNotMatch(JSON.stringify(input),/ASUNTO_ANTERIOR|FRASE_PRIVADA|NOTA_PRIVADA/);
  assert.ok(!reads.includes("eli_chat_operational_read"));
 }finally{globalThis.fetch=net}
});

test("count explicit upper bounds, leave exact and minimum lengths alone",()=>{
 assert.equal(wordLimit("Dímelo en una frase de hasta 25 palabras"),25);
 assert.equal(wordLimit("15 palabras como máximo"),15);
 assert.equal(wordLimit("máximo de 8 palabras"),8);
 assert.equal(wordLimit("mínimo de 8 palabras"),0);
 assert.equal(wordLimit("exactamente 8 palabras"),0);
 assert.equal(fitsWords("uno dos tres",2),false);
});
test("a long response can be rewritten once, with no tool execution or silent truncation",async()=>{
 const net=globalThis.fetch;
 try{
  for(const [second,expected] of [["Mira hacia adelante.","Mira hacia adelante."],["Otra respuesta demasiado larga.","No pude ajustar el texto al límite solicitado."]]){
   let n=0;
   globalThis.fetch=async(_,opt)=>{const body=JSON.parse(opt.body);assert.ok(!body.tools);n++;
    return Response.json({choices:[{finish_reason:"stop",message:{content:n===1?"Sigue mirando hacia delante.":second}}]})};
   const result=await ownerReasoning("Dame una frase de hasta 3 palabras",[],async()=>Response.json([]),"fixture",[],[],false,()=>{},true,true,true,true);
   assert.equal(n,2);assert.equal(result,expected);
  }
 }finally{globalThis.fetch=net}
});
