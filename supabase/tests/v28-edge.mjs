import assert from "node:assert/strict";
import {v28Gate,v28Summary} from "../functions/_shared/eli-v28-policy.ts";
import {v27Tick,v27TaskReply,v27Command} from "../functions/_shared/eli-v27-tasks.ts";
import {fallbackOperationalTools,executeOperationalTool} from "../functions/_shared/eli-operational-tools.ts";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {Script} from "node:vm";
import {test} from "node:test";

const day="2026-12-18",id=crypto.randomUUID();
const selection={name:"agenda",args:{desde:day,hasta:day,vista:"disponibilidad"}};
const stats={reserved:2,confirmed:1,pending:1,to_confirm:0,completed:1,paid_without_amount:0,expected:2500,rejected:0,available:["16:00"]};
const result={domain:"agenda",from:day,to:day,data:{club_verified:true,days:{[day]:stats},receipts:{[day]:{total:500,count:1}},created:{[day]:2},cancellations:{[day]:{scheduled:1,recorded:1,club_since:day}}}};
const rpc=async()=>Response.json(result);
test("availability and recorded dates come from the unified source",async()=>{
 assert.equal(fallbackOperationalTools("¿Qué horarios libres hay hoy?",[],day)[0].args.vista,"disponibilidad");
 assert.match((await executeOperationalTool(selection,rpc,day)).text,/16:00/);
 assert.match((await executeOperationalTool({...selection,args:{...selection.args,vista:"canceladas"}},rpc,day)).text,/Club desde 2026-12-18/);
});
test("no slots asserted when source is incomplete",async()=>{
 const data={...result.data,club_verified:false,days:{[day]:{...stats,available:null}}};
 const answer=await executeOperationalTool(selection,async()=>Response.json({...result,data}),day);
 assert.equal(answer.status,"partial");assert.match(answer.text,/sin verificar/);
});
test("owner, representative and client routes",async()=>{
 for(const profile of ["representative","client"])assert.equal(v28Gate("Centro de control",profile).read,undefined);
 assert.ok(v28Gate("ELI, estado de ELI","owner").read);
 assert.match(await v28Summary(async()=>Response.json({},{status:403})),/No pude verificar/);
 assert.match(await v28Summary(async()=>Response.json({measured_at:day,supervision:{tasks:{active:1,completed:2,approval:0},active:1,resolved:1,approval:1,history:[]}})),/Autorizaciones pendientes · 1/);
});
test("denied and restricted actions never request tools",()=>{
 for(const m of ["Contrata un servicio","acepta cargos","eleva tus permisos","comparte el informe privado con terceros"])assert.match(v28Gate(m,"owner").reply,/prohibida/);
 for(const m of ["Publica V28","Modifica el código","Cambia la automatización","Cambia las automatizaciones"])assert.match(v28Gate(m,"owner").reply,/autorización/);
 assert.equal(v28Gate("Reintenta el diagnóstico "+id,"owner"),null);
 assert.equal(v28Gate("Quiero reservar una cita","client"),null);
});
const objective="ELI, revisa la agenda de EDDELI y Club ELI, consulta los cursos y matrículas de Academia, comprueba el último commit de GitHub y prepara un informe privado para mí. Continúa trabajando aunque cierre la aplicación.";
test("natural task intake and progress remain available",async()=>{
 assert(v27Command.test(objective));assert.equal(v28Gate(objective,"owner"),null);
 const reply=await v27TaskReply(objective,id,async(_,a)=>{assert(a.p_notify);return {id,status:"queued",plan:[],evidence:[],updated_at:day,cursor:0}});
 assert.match(reply,/Recibida/);
});
const evidence=[{tool:"agenda",checked_at:day,data:{...stats,day,club_verified:true,cancelled:1,calendar_since:day,conflicts:1}},{tool:"academia",checked_at:day,data:{courses:1,enrollments:8}},{tool:"github",checked_at:day,data:{ref:"refs/heads/main",sha:"a".repeat(40)}}];
async function tick(ev){
 let first=true,call;
 await v27Tick(async(_,args)=>{
  if(args.p_action==="claim"){if(!first)return null;first=false;return {id,plan:["agenda","academia","github"],objective,cursor:3,evidence:ev,lease:crypto.randomUUID()}}
  call=args;
 });
 return call;
}
test("task verifies fields and discloses slot conflict",async()=>{
 const answer=await tick(evidence);
 assert.equal(answer.p_action,"report");
 for(const word of ["16:00","Club desde","horarios con reservas","8 matrículas","a".repeat(40)])assert(answer.p_data.includes(word));
});
test("incomplete or contradictory evidence never completes",async()=>{
 for(const ev of [evidence.slice(1),[{...evidence[0],data:{...evidence[0].data,pending:99}},...evidence.slice(1)],[{...evidence[0],data:{...evidence[0].data,available:["99:99"]}},...evidence.slice(1)]])
  assert.notEqual((await tick(ev)).p_action,"report");
});
test("dashboard renders data using text nodes and keeps absent measurements distinct",async()=>{
 const html=await readFile(new URL("../../whatseli/control-eli.html",import.meta.url),"utf8");
 const src=html.split('<script type="module">')[1].split('</script>')[0];
 new Script(src);
 for(const [,name] of src.matchAll(/(?:get|putList)\("([^"]+)"/g))assert(html.includes('id="'+name+'"'),name);
 const nodes=new Map();
 const create=()=>({children:[],classList:{toggle(){}},replaceChildren(){this.children=[]},append(...a){this.children.push(...a)}});
 const doc={getElementById(id){if(!nodes.has(id))nodes.set(id,create());return nodes.get(id)},createElement:create};
 const render=new Function("document",src.slice(src.indexOf("const get ="),src.indexOf("const chatFrame="))+";return render")(doc);
 render({metrics:{}});assert.equal(nodes.get("v28").hidden,true);
 render({metrics:{agenda_verified:true,agenda:stats,agenda_day:day},measured_at:new Date().toISOString(),
 supervision:{tasks:{active:2,completed:1,approval:0,failed:0},approval:1,active:1,resolved:2,queue:[],history:[{service:"QA",evidence:{latest:"<em>dato</em>",approval:true}}]}});
 assert.equal(nodes.get("v28").hidden,false);
 assert.match(nodes.get("v28-current").children[0].textContent,/<em>dato<\/em>/);
 assert.match(nodes.get("v28-slots").textContent,/16:00/);
 assert.match(nodes.get("v28-usage").textContent,/Sin medición/);
});
test("WhatsEli entry parses and routes before the legacy executor",async()=>{
 const src=await readFile(new URL("../functions/whatseli-chat/index.ts",import.meta.url),"utf8");
 stripTypeScriptTypes(src);
 assert(src.indexOf("const gate=v28Gate")>0&&src.indexOf("const gate=v28Gate")<src.indexOf("await operationTaskReply"));
});

test("old and new task identifiers stay compatible",async()=>{
 for(const version of ["V27","V28"]) {
   const query="Estado tarea "+version+" "+id;
   assert(v27Command.test(query));
   const answer=await v27TaskReply(query,id,async(_,a)=>{
      assert.equal(a.p_action,"status");assert.equal(a.p_id,id);
      return {id,status:"working",cursor:1,plan:["agenda","academia"],evidence:evidence.slice(0,1),updated_at:day};
   });
   assert.match(answer,/Ejecutando/);
   assert.match(answer,/Academia/);
 }
});
