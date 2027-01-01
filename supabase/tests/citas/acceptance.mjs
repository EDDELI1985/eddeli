// Run only with disposable local Auth/PostgREST, never with production credentials.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {execFileSync} from "node:child_process";
import {randomBytes,randomUUID} from "node:crypto";
const {API_URL:api,ANON_KEY:key,SERVICE_ROLE_KEY:service,ELI_CITA_ORIGIN:origin,BROWSER,TEST_MODULES}=process.env;
assert.match(api,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
assert.equal(origin,"http://127.0.0.1:8126");
const require=createRequire(TEST_MODULES+"/package.json");
const {chromium}=require("playwright"),{createClient}=require("@supabase/supabase-js");
const client=(token=key)=>createClient(api,token,{auth:{persistSession:false,autoRefreshToken:false}});
const sql=q=>execFileSync("docker",["exec","-i","supabase_db_citas-test","psql","-XAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"],{input:q,encoding:"utf8"}).trim();
const rand=()=>randomBytes(32).toString("hex");
async function login(){
 const c=client(),email=randomUUID()+"@example.org",password=rand();
 const a=await client(service).auth.admin.createUser({email,password,email_confirm:true});
 if(a.error)throw a.error;
 const {data,error}=await c.auth.signInWithPassword({email,password});
 if(error)throw error;
 return {db:c,uid:data.user.id,access:data.session.access_token};
}
const owner=await login(),other=await login(),anon=client();
sql("insert into private.test_owner values('"+owner.uid+"')");
async function ok(db,name,body={}){
 const {data,error}=await db.rpc(name,body);
 if(error)throw Error(name+" "+error.code+" "+error.message.slice(0,120));
 return data;
}
async function deny(db,name,body={}){
 const r=await db.rpc(name,body);
 assert.ok(r.error||r.data===false||r.data===null,"Unexpected access to "+name);
}
assert.deepEqual(await ok(owner.db,"eli_cita_owner"),[]);
for(const db of [anon,other.db]){
 await deny(db,"eli_cita_owner");
 await deny(db,"eli_cita_bridge",{doc:{source:"club",booking:randomUUID()},secret:rand()});
}
assert.equal(sql("select count(*) from pg_class where relnamespace='private'::regnamespace and relname in ('eli_cita','eli_cita_msg') and relrowsecurity and not has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE') and not has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE')"),"2");
console.log("PASS Supabase Auth + PostgreSQL: owner only, no raw table access, bridge service only");
const read=p=>readFileSync(p,"utf8");
const club=read("club-de-fans-eli.js");
const component=club.slice(club.indexOf("function resetPublicBooking(){"),club.indexOf("publicAccess.hidden=true;member.hidden=false;updatePublicClub();",club.indexOf("function resetPublicBooking(){")));
assert.ok(component.includes("eli_chat_ticket"));
const ui=read("whatseli/index.html");
assert.ok(ui.includes('id="citaList"')&&ui.includes("eliBookingInbox?.connect")&&ui.includes('src="./cita.js"'));
const page=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="mount"></div>
<script src="/whatseli/abrir-cita.js"></script><script src="/club-reservas-plantilla.js"></script><script>
 const publicBooking=document.querySelector('#mount'),bookingProofs=new Map(),card=null,token=null;
 let latestGuestBooking=null;
 const randomClubToken=EliCita.random,rememberGuestBooking=x=>latestGuestBooking=x;
 async function rpc(n,body){
  const res=await fetch('/rest/v1/rpc/club_'+n,{method:'POST',headers:{apikey:'${key}','Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!res.ok)throw Error('Registro rechazado');
  return res.json()
 }
 ${component}
 resetPublicBooking();
 </script>`;
const inbox=`<!doctype html><link rel="stylesheet" href="/whatseli/cita.css"><section id="citaList" hidden></section>
<script src="/whatseli/cita.js"></script><script>
 function connect(access){
  const db={rpc:async(name,body)=>{
    const res=await fetch('/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:'${key}',Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify(body)});
    return res.ok?{data:await res.json()}:{error:await res.json()};
  }};
  window.eliBookingInbox.connect(db,"isolated",()=>true);
 }
</script>`;
const server=createServer(async(req,res)=>{
 try{
 const path=req.url.split("?")[0];
 if(path.startsWith("/rest/v1/rpc/")||path==="/functions/v1/eli-booking-entry"){
  const parts=[];for await(const b of req)parts.push(b);
  const headers={"Content-Type":"application/json",apikey:key,origin};
  if(req.headers.authorization)headers.Authorization=req.headers.authorization;
  const r=await fetch(path.startsWith("/rest")?api+path:"http://127.0.0.1:8000",{method:"POST",headers,body:Buffer.concat(parts)});
  res.writeHead(r.status,{"Content-Type":"application/json"});res.end(await r.text());return;
 }
 if(path==="/"||path==="/owner"){res.setHeader("Content-Type","text/html; charset=utf-8");res.end(path==="/"?page:inbox);return}
 if(!["/club-reservas-plantilla.js","/whatseli/cita.html","/whatseli/cita.js","/whatseli/cita.css","/whatseli/abrir-cita.js"].includes(path)){res.writeHead(404).end();return}
 const mime=path.endsWith(".js")?"text/javascript":path.endsWith(".css")?"text/css":"text/html";
 res.setHeader("Content-Type",mime+"; charset=utf-8");
 res.end(read(path.slice(1)).replaceAll("https://ywkqfmxtceyktovyzhbt.supabase.co",path.endsWith("html")?origin:origin).replace(/sb_publishable_[a-zA-Z0-9_-]+/g,key))
 }catch{res.writeHead(500).end()}
});
await new Promise(r=>server.listen(8126,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:BROWSER,headless:true});
const mobile=async()=>{
 const p=await browser.newPage({viewport:{width:375,height:760},isMobile:true,hasTouch:true});
 p.setDefaultTimeout(10500);
 await p.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
 p.on("pageerror",e=>console.log("UI ERROR",e.message.slice(0,110)));
 p.on("response",r=>{if(r.status()>=400)console.log("UI HTTP",new URL(r.url()).pathname,r.status())});
 return p
};
const click=(p,name)=>p.getByRole("button",{name,exact:true}).first().click();
const wait=(p,t)=>p.getByText(t).first().waitFor();
const post=async(p,m)=>{await p.getByLabel("Mensaje de cita").fill(m);await click(p,"Enviar");await wait(p,m)};
let day=new Date(Date.now()+4*86400000);if(day.getUTCDay()===1)day.setUTCDate(day.getUTCDate()+1);
async function book(name,hour){
 const p=await mobile();await p.goto(origin);
 await click(p,"Reservar citas");
 await p.locator('input[name=name]').fill(name);
 await p.locator('input[name=phone]').fill('5550000'+hour.slice(0,2));
 await p.locator('input[name=date]').fill(day.toISOString().slice(0,10));
 await p.locator('select[name=hour]').selectOption(hour);
 assert.equal(await p.getByText("Registrar y abrir WhatsApp",{exact:true}).count(),1);
 await click(p,"Registrar y hablar con ELI");
 await p.waitForURL(origin+"/whatseli/cita.html");
 await wait(p,"¡Hola, "+name);
 assert.ok((await p.locator(".crLog").innerText()).includes(hour));
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 return p;
}
try{
 const a=await book("Alba","09:00"),b=await book("Bela","10:00");
 assert.equal(sql("select count(*) from club.public_booking_requests"),"2");
 const list=()=>ok(owner.db,"eli_cita_owner");
 const rows=await list();assert.equal(rows.length,2);
 const ra=rows.find(x=>x.name==="Alba"),rb=rows.find(x=>x.name==="Bela");
 assert.ok(ra&&rb&&ra.id!==rb.id);
 const secret=p=>p.evaluate(()=>sessionStorage.getItem("eli-booking-chat"));
 const sa=await secret(a),sb=await secret(b);assert.ok(sa&&sb&&sa!==sb);
 const msg=(s,args={})=>ok(anon,"eli_cita_guest",{secret:s,...args});
 assert.equal((await msg(sa)).name,"Alba");
 assert.equal((await msg(sb)).name,"Bela");
 console.log("PASS Chromium mobile: two independent guest bookings, verified context, no login, no URL parameters");
 const c=await mobile();await c.goto(a.url());await wait(c,"no está disponible");
 assert.ok(!(await c.locator("body").innerText()).includes("Alba"));
 await a.reload();await wait(a,"¡Hola, Alba");
 await post(a,"¿Cuánto cuesta?");await wait(a,"332.50 CUP.");
 await click(a,"Hablar con Dairovis");await wait(a,"pendiente para Dairovis");
 const o=await mobile();await o.goto(origin+"/owner");await o.evaluate(t=>connect(t),owner.access);
 await wait(o,"Bela");await o.locator("#citaList button").filter({hasText:"Alba"}).click();
 await wait(o,"Quiero hablar con Dairovis.");await click(o,"Intervenir");
 await wait(o,"Dairovis atiende");await post(o,"Hola Alba, te atiendo personalmente.");
 await wait(a,"Hola Alba, te atiendo personalmente.");
 await post(a,"¿Cuál es mi horario?");await wait(o,"¿Cuál es mi horario?");
 assert.equal((await msg(sa)).messages.at(-1).sender,"guest");
 assert.ok(!JSON.stringify(await msg(sb)).includes("Alba"));
 await click(o,"Devolver a ELI");await wait(o,"ELI atiende");
 await post(a,"¿Cuándo es mi cita?");await wait(a,"Tengo anotado");
 await click(o,"Volver");
 await o.evaluate(()=>window.eliBookingInbox.clear());assert.equal(await o.locator("#citaList button").count(),0);
 console.log("PASS owner inbox, handoff, live reply, silent assistant, resume, inbox clear");
 await deny(other.db,"eli_cita_owner",{action:"send",room_id:ra.id,message:"no",nonce:randomUUID()});
 await deny(anon,"eli_cita_guest",{secret:sa,room_id:rb.id});
 await deny(anon,"eli_cita_guest",{secret:rand()});
 const bid=sql("select booking from private.eli_cita where first_name='Alba'");
 await deny(anon,"club_eli_chat_ticket",{p_id:bid,p_ticket:rand(),p_proof:rand()});
 assert.equal((await fetch("http://127.0.0.1:8000",{method:"POST",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify({secret:rand()})})).status,403);
 const nonce=randomUUID();
 const repeat=()=>msg(sb,{message:"<b>texto del chat</b>",nonce});
 await Promise.all([repeat(),repeat()]);
 const log=(await msg(sb)).messages;assert.equal(log.filter(m=>m.request===nonce).length,0);
 assert.equal(log.filter(m=>m.body.includes("<b>")).length,1);
 await b.reload();await wait(b,"<b>texto del chat</b>");assert.equal(await b.locator(".crLog b").count(),0);
 await msg(sb,{finish:true});await deny(anon,"eli_cita_guest",{secret:sb});
 sql("update private.eli_cita set expires=now()-interval '1 second' where first_name='Alba'");
 await deny(anon,"eli_cita_guest",{secret:sa});
 assert.equal((await list()).length,2);
 console.log("PASS copied link, ordinary user, wrong proof, foreign room, retry, literal rendering, closure and expiry");
 const studio=randomUUID(),ss=rand();
 sql("insert into public.estudio_reservas(id,titular,nombre,servicio,fecha,hora,total) values('"+studio+"','"+other.uid+"','Luz','Lifting',current_date+4,'15:00',200)");
 await deny(owner.db,"eli_cita_estudio",{booking_id:studio,secret:rand()});
 assert.equal(await ok(other.db,"eli_cita_estudio",{booking_id:studio,secret:ss}),true);
 assert.equal(await ok(other.db,"eli_cita_estudio",{booking_id:studio,secret:ss}),true);
 assert.equal((await msg(ss)).name,"Luz");
 const card=randomUUID(),ticket=rand();
 sql("insert into club.appointment_requests(id,member_id,service,preference,verification_snapshot) values('"+card+"',76,'unas|Gel','Tarde','{\"name\":\"Sol\",\"total\":300}')");
 const issue=t=>ok(anon,"club_eli_chat_ticket",{p_id:card,p_ticket:ticket,p_card:true,p_token:t});
 assert.equal(await issue("wrong"),false);assert.equal(await issue("fixture-member"),true);
 assert.equal((await ok(anon,"club_eli_chat_context",{p_ticket:ticket})).name,"Sol");
 console.log("PASS Studio authenticated owner and Club card credentials");
}finally{await browser.close();server.closeAllConnections();server.close()}
