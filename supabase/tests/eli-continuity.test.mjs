import assert from "node:assert/strict";
import test from "node:test";
import {continuity,compareOptions} from "../functions/_shared/eli-continuity.ts";
const data="A 10 ventas a 500 CUP, costo unitario 100, gastos fijos 1900; B 10 ventas a 300 CUP, costo unitario 100, gastos fijos 0";
const compare="Compara para promoción: "+data;
const now=Date.parse("2027-01-02T03:00:00Z");
const row=body=>({body,sender:"user",created_at:"2026-12-30T12:00:00Z"});
const ask=(s,rows=[],rpc=async()=>Response.json([]))=>continuity("owner",s,"test",rpc,async()=>rows,now);
test("profit vs revenue and sensitivity to volume",async()=>{
 const answer=(await ask(compare)).answer;
 assert.match(answer,/elegiría A/);assert.match(answer,/100 CUP/);
 assert.match(answer,/elección cambia a B/);assert.match(answer,/5 ventas/);
});
test("use integer cents and reject incomplete or incompatible amounts",()=>{
 assert.match(compareOptions(data.replace("500 CUP","500,25 CUP")),/102,5 CUP/);
 for(const d of [data.replace("500 CUP","500 USD"),data.replace("B ","A "),data+" y 10% extra",data.replace("10 ventas","0 ventas"),""])assert.equal(compareOptions(d),null);
});
test("no forced winner on loss, tie or negative unit margin",()=>{
 assert.match(compareOptions(data.replace("1900","2000")),/misma ganancia/);
 const loss=compareOptions(data.replace("500 CUP","10 CUP").replace("300 CUP","50 CUP"));
 assert.match(loss,/ninguna genera ganancia/);assert.match(loss,/negativo/);
});
test("fresh follow-up recalculates both options and old follow-up is ambiguous",async()=>{
 const q="¿Y si vendo un 30% menos?";
 assert.match((await ask(q,[{...row(compare),created_at:new Date(now-3000).toISOString()}])).answer,/elegiría B/);
 assert.match((await ask(q,[row(compare)])).answer,/Qué dos opciones/);
});
test("resume only eligible user entries and label the Cuban date",async()=>{
 const rows=[row("Guarda experiencia de promoción: falló un sorteo"),row("Promoción clave privada"),{...row("Promoción falsa"),sender:"eli"},row(compare)];
 assert.match((await ask("retoma lo de promoción",rows)).answer,/30\/12\/2026/);
 assert.doesNotMatch((await ask("retoma lo de promoción",rows)).answer,/privada|falsa|sorteo/);
 assert.match((await ask("retoma lo de promoción",[{...row(compare),created_at:"2025-01-01"}])).answer,/no encontré/);
});
test("recall yesterday in Cuba across New Year",async()=>{
 const rows=[{...row("El plan del escaparate azul"),created_at:"2027-01-01T04:30:00Z"}];
 assert.match((await ask("retoma lo de ayer",rows)).answer,/31\/12\/2026/);
});
test("no cross-role reads or writes",async()=>{
 let calls=0;
 for(const role of ["client","representative","admin"])for(const msg of [compare,"retoma lo de promoción","Guarda experiencia de promoción: falló un sorteo"]){
  assert.equal(await continuity(role,msg,"id",()=>calls++,()=>calls++),null);
 }
 assert.equal(calls,0);
});
test("do not acknowledge a save without matching read-back",async()=>{
 const rpc=async n=>Response.json(n==="eli_memory_save"?true:[]);
 assert.match((await ask("Guarda experiencia de promoción: funcionó un ensayo",[],rpc)).answer,/No pude comprobar/);
});
test("scope experience to the exact topic and use the latest outcome for repeated trials",async()=>{
 const records=["Experiencia [promocion] falló: dos horarios","Experiencia [promocion] funcionó: dos horarios","Experiencia [otra promocion] funcionó: secretos"].map(note=>({note,kind:"note"}));
 const out=await ask(compare,[],async()=>Response.json(records));
 assert.match(out.answer,/te falló/);assert.doesNotMatch(out.answer,/te funcionó|secretos/);
});
test("an unavailable memory does not invalidate independent arithmetic",async()=>{
 const out=await ask(compare,[],async()=>Response.json(null,{status:503}));
 assert.match(out.answer,/elegiría A/);assert.equal(out.audit,"razonamiento:parcial");
});
test("existing commands fall through including private tasks and diagnostics",async()=>{
 for(const s of ["diagnóstico integral","retoma la tarea de hoy","recuerda que prefiero respuestas cortas","Compara estas alternativas para mi negocio"])assert.equal(await ask(s),null);
});

test("recalculate after an explicit resume, never jump across a topic change",async()=>{
 const back={...row("Retoma lo de promoción"),created_at:new Date(now-3000).toISOString()};
 const q="¿Y si vendo un 30% menos?";
 assert.match((await ask(q,[back,row(compare)])).answer,/elegiría B/);
 assert.doesNotMatch((await ask(q,[row("Hablemos de otra cosa"),back,row(compare)])).answer,/elegiría B/);
});

test("supplier unit charge does not route to a salon calendar, real collections still do",async()=>{
 globalThis.Deno={env:{get:()=>undefined}};
 const {ownerReasoning}=await import("../functions/_shared/eli-v25-engine.ts");
 const calls=[];
 const read=async(name)=>{calls.push(name);return Response.json(null,{status:503})};
 const check=msg=>ownerReasoning(msg,[],read,null,[],[],false,()=>{},true,true,true);
 await check("Compara dos proveedores de igual calidad. A cobra 8 por unidad y B cobra 10 por unidad. ¿Cuál conviene por costo total?");
 assert.deepEqual(calls,[]);
 await check("¿Cuánto cobramos hoy en el salón?");
 assert.deepEqual(calls,["eli_chat_operational_read"]);
});

test("replay of the live 120B reply in run 53063130973 keeps amounts but removes an invented euro unit",async()=>{
 const {groundedAmounts}=await import("../functions/_shared/eli-continuity.ts");
 const question="Compara para un taller ficticio dos proveedores de la misma calidad. El proveedor A exige 900 de anticipo y el B exige 300. El presupuesto máximo de anticipo es 500. Elige uno, di por qué y qué dato revisarías antes de contratar. Máximo tres frases.";
 const reply="Dairovis, El proveedor B es el único que respeta el límite de anticipo de 500 €, pues su requisito es de 300 € frente a los 900 € del A. Lo elijo porque permite iniciar el proyecto sin sobrepasar el presupuesto disponible. Antes de contratar revisaría el costo total del suministro y los plazos de entrega para asegurarnos de que el ahorro inicial no implique gastos o demoras mayores.";
 assert.equal(groundedAmounts(question,reply),reply.replaceAll("\u202f€",""));
 assert.equal(groundedAmounts(question+" Los importes están en euros.",reply),reply);
 assert.equal(groundedAmounts("elige","A cuesta 440 y B cuesta 500"),"A cuesta 440 y B cuesta 500");
});
