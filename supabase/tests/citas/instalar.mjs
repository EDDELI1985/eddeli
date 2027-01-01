// Real app files, local server. No bookings, no external traffic, no real accounts.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync,existsSync} from "node:fs";
import {createServer} from "node:http";
import {resolve,extname} from "node:path";
const require=createRequire(process.env.TEST_MODULES+"/package.json");
const {chromium}=require("playwright");
const sdk=resolve(process.env.TEST_MODULES,"node_modules/@supabase/supabase-js/dist/umd/supabase.js");
assert.ok(existsSync(sdk));
const base="http://127.0.0.1:8137/eddeli/";
let slow=false,broken=false;
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,base);
 const path=url.pathname.slice("/eddeli/".length)||"index.html";
 if(!url.pathname.startsWith("/eddeli/")||path.includes("..")||!existsSync(path)||broken&&path==="club-de-fans-eli.js"){
  res.writeHead(404).end();return
 }
 if(slow&&path==="index.html")await new Promise(r=>setTimeout(r,700));
 const type={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".webp":"image/webp",".png":"image/png",".webmanifest":"application/manifest+json"}[extname(path)];
 if(!type){res.writeHead(404).end();return}
 res.writeHead(200,{"Content-Type":type,"Cache-Control":"no-store"});res.end(/^(whatseli\/cita\.(html|js))$/.test(path)?readFileSync(path,"utf8").replaceAll("https://ywkqfmxtceyktovyzhbt.supabase.co","http://127.0.0.1:8137"):readFileSync(path))
});
await new Promise(r=>server.listen(8137,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:process.env.BROWSER,headless:true,args:["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
let posts=0;
async function mobile(width){
 const p=await browser.newPage({viewport:{width,height:760},isMobile:true,hasTouch:true,locale:"es-ES"});
 p.setDefaultTimeout(7500);
 p.on("pageerror",e=>console.log("app error",e.message.slice(0,100)));
 await p.route("**/*",route=>{
   const req=route.request(),u=req.url();
   if(u.startsWith(base))return route.continue();
   if(u.startsWith("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"))return route.fulfill({path:sdk,contentType:"text/javascript"});
   if(req.method()==="POST"&&/booking|estudio_reservas|eli_cita/.test(u))posts++;
   return route.abort();
 });
 return p
}
const action=(p,name)=>p.getByRole("button",{name,exact:true});

// UI checks only. The intercept never contacts the Club or a real conversation.
async function chat(mode,width){
 const p=await mobile(width);
 const errors=[];
 p.on("pageerror",err=>errors.push(err.message));
 await p.addInitScript(mode=>{
  if(mode==="apple")Object.defineProperty(navigator,"userAgent",{value:"iPhone"});
  if(mode==="installed")Object.defineProperty(navigator,"standalone",{value:true});
  if(!sessionStorage.started){
   sessionStorage.started="yes";
   sessionStorage.setItem("eli-booking-chat","a".repeat(64));
  }
  window.addEventListener("beforeinstallprompt",ev=>{if(ev.isTrusted)ev.stopImmediatePropagation()});
  window.promptCount=0;
 },mode);
 await p.route("**/rest/v1/rpc/**",route=>{
  const req=route.request(),op=new URL(req.url()).pathname.split("/").pop();
  if(op==="eli_cita_recordar")return route.fulfill({json:true});
  assert.equal(op,"eli_cita_guest");
  const messages=req.postDataJSON().after_n?[]:[{n:1,sent:"2027-01-01T10:00:00Z",sender:"eli",body:"Hola, Sol. Aquí está tu cita."}];
  return route.fulfill({json:{name:"Sol QA",avatar_rev:0,source:"club",mode:"eli",service:"Manicura",slot:"Sábado 9:00",total:100,messages}});
 });
 await p.goto(base+"whatseli/cita.html");
 await action(p,"Guardar mi chat").waitFor();
 assert.equal(await p.locator(".crInvite").count(),0);
 await action(p,"Guardar mi chat").click();await p.getByText("Chat guardado.",{exact:false}).first().waitFor();
 if(mode==="installed"){
  assert.equal(await p.locator(".crInvite").count(),0);
  assert.deepEqual(errors,[]);await p.close();console.log("PASS installed standalone mode hides invitation");return;
 }
 const invitation=p.locator("#citaGuest .crLog .crBubble.crInvite");await invitation.waitFor();
 assert.equal(await invitation.count(),1);
 assert.ok(await invitation.locator("img").count());
 await action(p,"Descargar EDDELI").waitFor();await action(p,"Ahora no").waitFor();
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.equal(await p.locator("input:visible").count(),0);
 if(mode==="prompt"){
  await p.evaluate(()=>{
   const ev=new Event("beforeinstallprompt",{cancelable:true});
   ev.prompt=async()=>{window.promptCount++};ev.userChoice=Promise.resolve({outcome:"accepted"});
   window.dispatchEvent(ev)
  });
  assert.equal(await p.evaluate(()=>window.promptCount),0);
  await action(p,"Descargar EDDELI").click();await invitation.waitFor({state:"detached"});
  assert.equal(await p.evaluate(()=>window.promptCount),1);
  console.log("PASS install on tap only (synthetic browser prompt), no automatic installation");
 }else{
  await action(p,"Descargar EDDELI").click();
  await invitation.getByText(mode==="apple"?"En Safari":"En Chrome",{exact:false}).waitFor();
  await action(p,"Ahora no").click();await invitation.waitFor({state:"detached"});
  await p.getByLabel("Mensaje de cita").waitFor();await p.reload();
  await p.getByText("Hola, Sol. Aquí está tu cita.",{exact:false}).waitFor();
  assert.equal(await p.locator(".crInvite").count(),0);
  await action(p,"Opciones").click();await action(p,"Instalar EDDELI").waitFor();
  console.log("PASS "+mode+" guide, decline and resume, install retained in options, "+width+"px");
 }
 assert.deepEqual(errors,[]);await p.close()
}
try{
 await chat("chrome",360);await chat("apple",375);await chat("prompt",390);await chat("installed",360);
 assert.equal(posts,0);
 console.log("PASS no external requests to booking API");
}finally{await browser.close();server.closeAllConnections();server.close()}
