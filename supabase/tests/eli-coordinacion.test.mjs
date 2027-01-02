import test from "node:test";
import assert from "node:assert/strict";
import {weeklyPlan,projectColor,fitsList,requestedList} from "../functions/_shared/eli-general.ts";
import {splitGoal,checkedDistribution} from "../functions/_shared/eli-plan.ts";
import {timeline,recover,researchQuery,jointReply} from "../functions/_shared/eli-depth.ts";
import {ownerAnalysis} from "../functions/_shared/eli-owner-analysis.ts";
import {dataset,checkedPython} from "../functions/_shared/eli-brain.ts";
const q="Quiero 12 citas en 7 días, no trabajo los domingos y escribe tres anuncios diferentes para Instagram";
const day="2027-01-01", data={day,days:[],slots:[]};
const now=Date.now(), row=(body,minutes=1,sender="user")=>({sender,body,created_at:new Date(now-60000*minutes).toISOString()});
const read=async n=>{assert.equal(n,"eli_owner_outcomes");return Response.json(data)};
test("plan, dates, Instagram, three distinct drafts, fresh follow-up",async()=>{
 const p=weeklyPlan(q);
 const {answer}=await ownerAnalysis("owner",q,read,async()=>null,p);
 const check=(a,n)=>{
  assert.doesNotMatch(a,/domingo|lunes \d/);
  assert.equal([...a.matchAll(/· (\d+)/g)].reduce((v,x)=>v+Number(x[1]),0),n);
  assert.equal(new Set([...a.matchAll(/«([^»]+)»/g)].map(m=>m[1])).size,3);
  assert.match(a,/Instagram/);
 };
 check(answer,12);
 const history=[row(q,2),row("Dairovis, "+answer,1,"eli")];
 const follow=weeklyPlan("¿Y si fueran 18?",history);
 assert.deepEqual(follow,{...p,goal:18});
 check((await ownerAnalysis("owner","¿Y si fueran 18?",read,async()=>null,follow)).answer,18);
 assert.equal(weeklyPlan("¿Y si fueran 18?",history,now+1800000),null);
 assert.equal(weeklyPlan("¿Y si fueran 18?",[]),null);
});
test("joint analysis keeps constraints, does not reread or send",async()=>{
 const query="Según lo que aprendiste de mis reservas, "+q;
 const p=weeklyPlan(query);assert.ok(p.balance);let reads=0;
 const r=await jointReply(12,async n=>{reads++;return read(n)},async()=>null,p);
 assert.equal(reads,1);assert.match(r,/Balance de reservas/);assert.match(r,/3 borradores para Instagram/);
 assert.doesNotMatch(r,/domingo/);
});
test("infeasible or ambiguous requests never produce a quota or call Groq",async()=>{
 for(const ask of ["Quiero 12 citas en 7 días, excepto los martes y viernes, máximo dos por día","Quiero 12 citas esta semana","Quiero 12 citas en 7 días solo el lunes","Quiero 12 citas en 7 días y 7 anuncios","Quiero 12 citas en 7 días, sin fines de semana, máximo una diaria"]){
  const p=weeklyPlan(ask);assert.ok(p,ask);
  const a=await ownerAnalysis("owner",ask,read,async()=>assert.fail(),p);
  assert.doesNotMatch(a.answer,/· \d/);assert.match(a.answer,/¿/);
 }
});
test("goal parsing leaves actions, credentials and non-owner decisions alone",async()=>{
 for(const ask of ["Confirma 12 citas en 7 días","Quiero 12 citas en 7 días, manda el mensaje","Quiero 12 citas en 7 días, mi contraseña es prueba","No quiero 12 citas en 7 días","No quiero doce citas en siete días","No quiero conseguir 100 citas en 7 días","No necesito 1 cita en 7 días","Ya tengo 12 citas en 7 días"])assert.equal(weeklyPlan(ask),null,ask);
 assert.equal(await ownerAnalysis("client",q,async()=>assert.fail(),async()=>assert.fail(),weeklyPlan(q)),null);
});
test("2688 calendar combinations plus corrupted sums and dates",()=>{
 const p=weeklyPlan("Quiero doce citas en siete días sin atender el fin de semana");
 assert.deepEqual(p.blocked,[0,1,6]);
 for(const start of [day,"2028-02-26","2027-12-29","2027-05-30","2027-03-10","2027-10-30","2027-04-04"])
 for(let mask=0;mask<64;mask++)for(const n of [1,5,12,17,99,999]){
  const blocked=[1,...[0,2,3,4,5,6].filter((_,j)=>mask&(1<<j))];
  const a={...p,goal:n,blocked};const out=splitGoal(start,a);
  if(mask===63){assert.equal(out,null);continue}
  const {dates,quota}=out;assert.equal(quota.reduce((v,k)=>v+k),n);
  assert.ok(dates.every(d=>!blocked.includes(new Date(d).getUTCDay())));
  assert.equal(dates.length,7-blocked.length);
  assert.equal(checkedDistribution(start,a,dates,quota.map(x=>x+1)),false);
  assert.equal(checkedDistribution(start,a,[start,...dates.slice(1)],quota),false);
 }
});
test("read a correction after a session change and reject wrong or ambiguous links",async()=>{
 const corr=row("Me equivoqué, lo hacemos el sábado",120),first=row("El proyecto Brisa se lanza el viernes",122);
 assert.deepEqual(timeline([corr,first],"brisa"),[first,corr]);
 const answer=await recover("¿Qué habíamos decidido sobre el proyecto Brisa?","brisa",[corr,first],async()=>({finish_reason:"stop",message:{content:"Será el viernes."}}),String);
 assert.match(answer,/sábado/);assert.doesNotMatch(answer,/viernes/);
 for(const other of [row("El proyecto Brisa y Viento se lanzan el viernes",122),row("Brisa costará 89",122),row("Brisa el viernes",185),row("Brisa el viernes",122,"eli")])assert.ok(!timeline([corr,other],"brisa").includes(corr));
 assert.ok(!timeline([corr,row("Hablemos sobre otro tema",121),first],"brisa").includes(corr));
});
test("project context transfers only an explicitly requested color",()=>{
 const a={kind:"note",note:"Para Brisa elegimos el color turquesa."},m="Redacta una invitación para Brisa usando el color que elegimos";
 assert.equal(projectColor(m,[a]),"turquesa");assert.equal(projectColor("Explícame qué es la luz",[a]),"");
 assert.equal(projectColor(m,[{...a,note:"Para Nube elegimos el color rojo."}]),"?");
 assert.equal(projectColor(m,[{...a,note:a.note+" Correo de prueba."}]),"?");
});
test("reject dropped or duplicate numbered items",()=>{
 assert.equal(requestedList("Escríbeme tres mensajes cortos"),3);
 assert.ok(fitsList("1. A\n2. B\n3. C",3));assert.ok(!fitsList("1. A\n2. B",3));assert.ok(!fitsList("1. A\n2. A!\n3. C",3));
});
test("statistical requests transfer all values or stop; wrong Python results rejected",()=>{
 const d=dataset("¿Cuánto da en promedio 10, 20, 30, 40 y 50?");assert.deepEqual(d,{ops:["mean"],values:[10,20,30,40,50]});
 assert.deepEqual(dataset("Calcula el promedio de 10, 20, 30, 40, 50"),d);
 assert.deepEqual(dataset("Calcula con Python la suma y la desviación estándar poblacional: 10, 20, 30, 40, 50").ops,["sum","pstdev"]);
 for(const s of ["Calcula con Python la suma y la desviación estándar: 10,20","Calcula la suma y moda: 1,2,3,4,5","Calcula con Python suma de clientes: 100,200"])assert.equal(dataset(s),null);
 assert.equal(checkedPython({finish_reason:"stop",message:{executed_tools:[{name:"python",output:"29"}]}},d),null);
});
test("equivalent public research prompts route to web; private query does not",()=>{
 for(const s of ["¿Qué novedades hay en inteligencia artificial esta semana?","¿Qué hay de nuevo en inteligencia artificial?","¿Cuáles son las últimas noticias de tecnología?"])assert.ok(researchQuery(s));
 assert.equal(researchQuery("¿Qué novedades hay en mis ventas?"),"");
});
test("beauty routing retains negations and blocks identifiers",async()=>{
 globalThis.Deno={env:{get:()=>undefined},serve:()=>{}};
 const {topics,finishAdvice}=await import("../functions/eli-citas-dialogo/index.ts");
 assert.deepEqual(topics("Quiero unas pestañas naturales"),["pestañas","acabado discreto y elegante"]);
 const a=topics("Quiero unas uñas rojas sin brillo para una boda");
 for(const wrong of ["Rojo mate. ¿Quieres brillo alternativo?", "Un dorado brillante.", "Prueba el rosa mate", "Un rojo mate con glitter", "Rojo con brillo o mate"]){
  const fixed=finishAdvice(a,wrong);
  assert.match(fixed,/rojo.*mate, sin brillo/);
 }
 assert.equal(finishAdvice(a,"Prueba un rojo intenso mate, sin brillo."),"Prueba un rojo intenso mate, sin brillo.");
 assert.equal(finishAdvice([...a,"evitar dorado"],"Rojo con brillo o mate"),null);
 assert.match(finishAdvice(topics("Uñas verdes sin brillo"),"Un esmalte mate azul"),/verde.*mate/);
 assert.equal(finishAdvice(["manicura"],"Rojo con brillo"),"Rojo con brillo");
 assert.ok(a.includes("acabado mate sin brillo"));assert.ok(!a.includes("acabado llamativo"));
 assert.ok(topics("Quiero uñas rojas con brillo").includes("acabado llamativo"));
 assert.ok(!topics("Quiero uñas cortas, pero no las quiero rojas").includes("rojo"));
 assert.deepEqual(topics("Uñas, mi correo es ana@example.com"),[]);
});

test("real Python 3 independently verifies all supported statistics and local fallback",async()=>{
 const {execFileSync}=await import("node:child_process");
 const {localStats}=await import("../functions/_shared/eli-brain.ts");
 const values="1.5, 2.5, 5, 8, 10.5, 20";
 const d=dataset("Calcula con Python la suma, media, mediana, máximo, mínimo, cantidad, desviación estándar muestral y desviación estándar poblacional: "+values);
 const program="import statistics as s,json\nxs=json.loads(input())\nprint(json.dumps(dict(mean=s.mean(xs),sum=sum(xs),median=s.median(xs),min=min(xs),max=max(xs),count=len(xs),stdev=s.stdev(xs),pstdev=s.pstdev(xs))))";
 const output=execFileSync("python3",["-c",program],{input:JSON.stringify(d.values),encoding:"utf8"});
 assert.equal(d.ops.length,8);
 const answer=checkedPython({finish_reason:"stop",message:{executed_tools:[{name:"python",output}]}},d);
 assert.ok(answer);assert.equal(answer.split("\n").slice(1).join(),localStats(d).split("\n").slice(1).join());
 assert.equal(dataset("Calcula el promedio de mis ventas de 5,6,7,8 y 9"),null);
 console.log("QA_LOCAL_PYTHON independent cross-check passed",d.ops);
});

test("daily limit before target and explicit exclusion of drafts",()=>{
 const p=weeklyPlan("Máximo 3 citas al día, quiero 12 citas en 7 días sin anuncios");
 assert.equal(p.goal,12);assert.equal(p.cap,3);assert.equal(p.drafts,0);assert.ok(!p.issue);
 assert.equal(weeklyPlan("Quiero 12 citas en 7 días, no quiero mensajes").drafts,0);
});
