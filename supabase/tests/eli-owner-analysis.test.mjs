import test from "node:test";
import assert from "node:assert/strict";
import {ownerAnalysis,semanticMatch,ownerIntent,evaluate} from "../functions/_shared/eli-owner-analysis.ts";
import {continuity} from "../functions/_shared/eli-continuity.ts";
const dates=["2026-12-18","2026-12-19","2026-12-20","2026-12-22","2026-12-23","2026-12-24","2026-12-25","2026-12-26","2026-12-27","2026-12-29","2026-12-30","2026-12-31"];
const sample=(values=dates.map((_,i)=>2+i))=>({day:"2027-01-01",days:values.map((value,i)=>({date:dates[i],value})),slots:dates.map((date,i)=>({date,filled:i<3?null:false}))});
const pick=async()=>null;
const rpc=async()=>Response.json(sample());
test("owner only, no RPC from other roles or ambiguous and write commands",async()=>{
 let called=0;
 for(const role of ["client","representative","admin"])assert.equal(await ownerAnalysis(role,"Pronóstico de reservas",()=>called++,pick),null);
 assert.equal(called,0);
 for(const msg of ["plan para conseguir 0 reservas","plan para conseguir 9 reservas y publica","Estado de mi plan V30","Prepara una tarea de agenda"])assert.equal(ownerIntent(msg),null);
});
test("out of sample errors prefer the most recent count on a consistent rise",()=>{
 const e=evaluate(sample());assert.equal(e.method,"último corte");assert.equal(e.forecast,13);assert.equal(e.error,1);
});
test("outcomes automatically change the strategy; unknown slots not counted",()=>{
 const a=sample();assert.equal(evaluate(a).count,9);assert.equal(evaluate(a).failed,true);
 a.slots.forEach(s=>s.filled=true);assert.equal(evaluate(a).failed,false);
 const b=sample([2,4,2,4,2,4,2,4,2,4,2,4]);assert.equal(evaluate(b).method,"media de seis cortes");
});
test("old, missing, duplicate and impossible observations do not produce confident predictions",()=>{
 assert.equal(evaluate(sample([2,3,4])).forecast,null);
 assert.equal(evaluate({...sample(),day:"2027-01-09"}).forecast,null);
 const d=sample();d.days.push(d.days[0]);assert.throws(()=>evaluate(d));assert.throws(()=>evaluate(sample([2,-1])));
});
test("semantic retrieval by intention without disclosing history to selector",async()=>{
 const rows=[{body:"Necesito pensar una promoción para el negocio",sender:"user",created_at:"2026-12-28T15:00:00Z"}];
 const call=async(...args)=>{assert.doesNotMatch(JSON.stringify(args),/pensar|negocio/);return "promocion"};
 const r=await continuity("owner","Retoma lo de las ofertas","id",rpc,async()=>rows,Date.parse("2027-01-01T22:00:00Z"),call);
 assert.match(r.answer,/pensar una promoción/);
 assert.equal(await semanticMatch("ofertas para mascotas",rows.map(r=>r.body),call),-1);
 assert.equal(await semanticMatch("ofertas",["turnos del salón"],pick),-1);
});
test("weekly plan reconciles units, omits Monday and has no mutation or send",async()=>{
 for(const n of [1,6,17,100]){
  const calls=[];
  const r=await ownerAnalysis("owner","Plan para conseguir "+n+" reservas en 7 días",async(name)=>{calls.push(name);return rpc()},pick);
  assert.deepEqual(calls,["eli_owner_outcomes"]);assert.match(r.answer,/Borrador/);assert.doesNotMatch(r.answer,/04\/01 ·/);
  assert.equal([...r.answer.matchAll(/· (\d+)/g)].reduce((acc,m)=>acc+Number(m[1]),0),n);
 }
});
test("failed read and sparse coverage return limitations, no invented amount",async()=>{
 assert.match((await ownerAnalysis("owner","Pronóstico de reservas",async()=>Response.json(null,{status:403}),pick)).answer,/no pude validar/);
 assert.match((await ownerAnalysis("owner","Pronóstico de reservas",async()=>Response.json(sample([])),pick)).answer,/no tengo suficientes/);
});
