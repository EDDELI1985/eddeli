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
 res.writeHead(200,{"Content-Type":type,"Cache-Control":"no-store"});res.end(readFileSync(path))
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
async function check(p){
 await action(p,"Registrar y hablar con ELI").waitFor();
 assert.equal(await action(p,"Registrar y abrir WhatsApp").count(),1);
 assert.ok(await action(p,"Registrar y abrir WhatsApp").isVisible());
 const box=await action(p,"Registrar y hablar con ELI").boundingBox();
 assert.ok(box?.width>170&&box.x>=-1&&box.x+box.width<=p.viewportSize().width+1,JSON.stringify(box));
 assert.ok(await p.locator("input[name=name]").isVisible());
}
try{
 const p=await mobile(375);
 await p.goto(base);
 await p.locator("#abrir-reservas-estudio").click();
 const link=p.getByRole("link",{name:"Reservar con WhatsEli",exact:true});
 await link.waitFor();
 assert.ok(await p.locator("#estudio-acceder").isVisible());
 const next=await link.getAttribute("href");
 await link.click();await check(p);
 assert.equal(p.url(),base);
 console.log("PASS Home > Reservar cita > Reservar con WhatsEli, no login, both actions visible, 375px");
 await p.evaluate(async()=>{await navigator.serviceWorker.ready;return true});
 const files=await p.evaluate(async()=>{const c=await caches.open("eddeli-shell-v52");return (await c.keys()).map(x=>x.url)});
 assert.ok(files.some(x=>x.endsWith("whatseli/eli-retrato.webp")));
 assert.ok(files.some(x=>x.endsWith("reservas-estudio.js?v=movil1"))&&files.some(x=>x.includes("abrir-cita.js?v=dialogo2")));
 slow=true;
 await p.goto(base+"#citas-club-eli");await p.reload();
 await action(p,"Reservar con WhatsEli").click();await check(p);
 console.log("PASS Club direct entry with service worker and delayed network");
 slow=false;
 const q=await mobile(360);
 await q.goto(new URL(next,base).href);await check(q);
 console.log("PASS deep link to public form 360px");
 const cachePage=await mobile(390);
 await cachePage.goto(base+"icon.svg");
 await cachePage.evaluate(async base=>{
  const c=await caches.open("eddeli-shell-v52");
  await c.put(base,new Response("<p>Previous app</p>",{headers:{"Content-Type":"text/html"}}));
  await c.put(base+"offline-lesson",new Response("kept"));
 },base);
 await cachePage.goto(base+"?refresh=1");
 await cachePage.evaluate(async()=>{await navigator.serviceWorker.ready;return true});
 assert.deepEqual(await cachePage.evaluate(async base=>{
   const c=await caches.open("eddeli-shell-v52");
   return [(await (await c.match(base)).text()).includes('id="estudio-whatseli"'),await (await c.match(base+"offline-lesson")).text()];
 },base),[true,"kept"]);
 console.log("PASS old cached home refreshed, offline content preserved");
 await cachePage.close();await q.close();await p.close();
 broken=true;
 const fallback=await mobile(375);
 await fallback.goto(new URL(next,base).href);await check(fallback);
 assert.equal(posts,0);
 console.log("PASS lightweight booking fallback, zero real booking requests");
}finally{await browser.close();server.closeAllConnections();server.close()}
