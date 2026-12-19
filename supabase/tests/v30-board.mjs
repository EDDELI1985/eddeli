// Run on a disposable runner. Inline fixtures, no credentials and no external page requests.
import {readFile,writeFile,mkdtemp} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
const src=await readFile(new URL("../../whatseli/control-eli.html",import.meta.url),"utf8");
const root=await mkdtemp(join(tmpdir(),"v30-ui-"));
for(const role of ["owner","representative","client"]){
 const data={administrator:"QA",measured_at:new Date().toISOString(),metrics:{agenda_verified:true,agenda_day:"2026-12-18",agenda:{confirmed:1,to_confirm:0,completed:0,cancelled:0,available:["16:00"]}},
 supervision:{tasks:{active:1,failed:0,completed:4,approval:0},active:1,resolved:1,approval:1,queue:[],history:[{service:"QA",evidence:{latest:"TEST-PRIVATE-28",importance:"Alta",action:"Diagnóstico",approval:true}}]}};
 const answer=role==="owner"?{data}:{error:{code:"42501"}};
 const board={day:"2026-12-15",goals:[],results:[],actions:{},plan:{time:"09:00",basis:"Agenda QA",goal:"META-30",
   tasks:[{key:"confirm",text:"ADMIN-QA",rank:1},{key:"offer",text:"<b>OFERTA-QA</b>",rank:2}]}};
 const db=`<script>const board=${JSON.stringify(board)}, answer=${JSON.stringify(answer)};
 window.confirm=()=>true;
 window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:"QA"}}}}),onAuthStateChange:()=>{}},
 rpc:async(name,params)=>{
  if(name!=="eli_v30_board")return answer;
  if(answer.error)throw Error("denied");
  const {p_action:a,p_args:p}=params;
  if(a==="set")board.goals=[{...p,ends:"2026-12-31",id:"qa"}];
  if(a==="cancel")board.goals=[];
  if(a==="done")board.actions[p.key]="done";
  if(a==="report")board.report={id:"TASK-30",state:"queued",stages:0,total:0};
  return {data:board}
 }})}
 </script>`;
 const html=src.replace(/<script defer src="[^"]+"><\/script>/,db).replace(/const chatSource=.*?;/,'const chatSource="about:blank";').replace('<head>',`<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src about:">`).replace('</body>',`<script>
 window.addEventListener("load",()=>setTimeout(async()=>{
    const el=id=>document.getElementById(id);
    const tick=()=>new Promise(r=>setTimeout(r,25));
    if(el("dashboard").hidden){
      if(el("v30").hidden&&el("status").innerText.includes("reservado")) document.body.dataset.result="denied";
      return;
    }
    if(!el("v28").innerText.includes("TEST-PRIVATE-28")||el("v30").hidden||
       !el("v30").innerText.includes("META-30")||el("v30-tasks").querySelector("b"))return;
    const f=el("v30-form");
    f.elements.horizon.value="month"; f.elements.target.value="17"; f.requestSubmit(); await tick();
    if(!el("v30-goals").innerText.includes("Mensual")||!el("v30-goals").innerText.includes("17"))return;
    el("v30-goals").querySelector("button").click(); await tick();
    if(!el("v30-goals").innerText.includes("no hay metas"))return;
    el("v30-tasks").querySelector("button").click(); await tick();
    if(!el("v30-tasks").innerText.includes("Marcada como hecha"))return;
    el("v30-report").click(); await tick();
    if(el("v30-job").innerText.includes("TASK-30")&&el("v30-report").hidden)
      document.body.dataset.result="owner";
 },200));</script></body>`);
 const path=join(root,role+".html");await writeFile(path,html);
 const dom=execFileSync("google-chrome",["--headless","--disable-background-networking","--disable-sync","--no-first-run","--user-data-dir="+join(root,role),"--window-size=390,850","--virtual-time-budget=1800","--dump-dom",pathToFileURL(path).href],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 const state=dom.match(/<body[^>]*data-result="([^"]+)"/)?.[1];
 assert.equal(state,role==="owner"?"owner":"denied",role+" rendered "+state);
 console.log("PASS Chrome",role,state);
}
