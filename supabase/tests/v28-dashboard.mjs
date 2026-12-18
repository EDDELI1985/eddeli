// Run on a disposable runner. Inline fixtures, no credentials and no external page requests.
import {readFile,writeFile,mkdtemp} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
const src=await readFile(new URL("../../whatseli/control-eli.html",import.meta.url),"utf8");
const root=await mkdtemp(join(tmpdir(),"v28-ui-"));
for(const role of ["owner","representative","client"]){
 const data={administrator:"QA",measured_at:new Date().toISOString(),metrics:{agenda_verified:true,agenda_day:"2026-12-18",agenda:{confirmed:1,to_confirm:0,completed:0,cancelled:0,available:["16:00"]}},
 supervision:{tasks:{active:1,failed:0,completed:4,approval:0},active:1,resolved:1,approval:1,queue:[],history:[{service:"QA",evidence:{latest:"TEST-PRIVATE-28",importance:"Alta",action:"Diagnóstico",approval:true}}]}};
 const answer=role==="owner"?{data}:{error:{code:"42501"}};
 const db='<script>window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:"QA"}}}}),onAuthStateChange:()=>{}},rpc:async()=>('+JSON.stringify(answer)+')})}</script>';
 const html=src.replace(/<script defer src="[^"]+"><\/script>/,db).replace(/const chatSource=.*?;/,'const chatSource="about:blank";').replace('<head>',`<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src about:">`).replace('</body>',`<script>window.addEventListener("load",()=>setTimeout(()=>{let panel=document.getElementById("dashboard");document.body.dataset.result=panel.hidden?(document.getElementById("status").innerText.includes("reservé")||document.getElementById("status").innerText.includes("reservado")?"denied":"unknown"):(panel.innerText.includes("TEST-PRIVATE-28")&&panel.innerText.includes("16:00")?"owner":"unknown");},250))</script></body>`);
 const path=join(root,role+".html");await writeFile(path,html);
 const dom=execFileSync("google-chrome",["--headless","--disable-background-networking","--disable-sync","--no-first-run","--user-data-dir="+join(root,role),"--window-size=390,850","--virtual-time-budget=1800","--dump-dom",pathToFileURL(path).href],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]});
 const state=dom.match(/<body[^>]*data-result="([^"]+)"/)?.[1];
 assert.equal(state,role==="owner"?"owner":"denied",role+" rendered "+state);
 console.log("PASS Chrome",role,state);
}
