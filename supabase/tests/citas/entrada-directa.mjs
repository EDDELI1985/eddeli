// Runs in the disposable Auth/PostgREST stack after acceptance.mjs has tested booking entry.
import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
export async function checkDirect({mobile,click,wait,post,msg,secret,sql,ok,deny,owner,anon,origin,client,service}){
 const count=()=>sql("select count(*) from private.eli_cita");
 const bookings=sql("select count(*) from club.public_booking_requests");
 const admin=client(service).auth.admin;
 const credentials=()=>({email:randomUUID()+"@example.org",password:randomBytes(16).toString("hex")+"A!7"});
 const mine=db=>ok(db,"eli_cita_mia",{op:"list"});
 const guestURL=origin+"/whatseli/cita.html",saveURL=origin+"/whatseli/guardar.html";
 async function fixture(p,tag,entry="Guardar chat"){
  const s=randomBytes(32).toString("hex"),b=randomUUID();
  assert.equal(sql("select private.eli_cita_start(jsonb_build_object('source','club','booking','"+b+"','name','Rosa QA','service','Semipermanente uñas cortas','slot','QA','total',332.5),'"+s+"')"),"t");
  await msg(s,{nonce:randomUUID(),message:tag});
  const room=sql("select id from private.eli_cita where booking='"+b+"'");
  await p.goto(guestURL);
  await p.evaluate(v=>sessionStorage.setItem("eli-booking-chat",v),s);
  await p.reload();await wait(p,tag);await click(p,entry);
  await p.waitForURL(saveURL);
  return {s,room};
 }
 async function type(p,c){
  await p.locator("#saveEmail").fill(c.email);await p.locator("#savePassword").fill(c.password);
 }
 async function linked(p,f,tag){
  const bubble=p.locator("dialog.citaRoom .crLog .crBubble.crMine").filter({hasText:tag});
  try{await bubble.waitFor()}catch(e){
   console.log("Save state",await p.evaluate(()=>({status:document.querySelector("#saveFeedback")?.textContent?.slice(0,100),bubbles:document.querySelectorAll(".crBubble").length,open:!!document.querySelector("dialog[open]")})));
   throw e;
  }
  assert.equal(await bubble.evaluate(el=>el.lastChild.textContent),tag);
  assert.equal(await p.locator("dialog .crName").innerText(),"Rosa QA");
  assert.equal(await p.locator(".crCode:visible, .crSaved input:visible, .crInvite:visible").count(),0);
  assert.equal(await secret(p),null);assert.equal(p.url(),origin+"/whatseli/");
  await deny(anon,"eli_cita_guest",{secret:f.s});
  assert.equal(sql("select count(*) from private.eli_cita_titular where room='"+f.room+"'"),"1");
  assert.equal(sql("select count(*) from private.eli_cita_pase where room='"+f.room+"'"),"0");
  assert.equal(sql("select count(*) from club.public_booking_requests"),bookings);
 }
 const p=await mobile(),account=credentials(),urls=[];
 p.on("request",r=>urls.push(r.url()));
 const a=await fixture(p,"Primera conversación de prueba","Descargar EDDELI y guardar mi chat");
 const before=count();
 await p.locator("#quickSave").waitFor();
 assert.equal(await p.locator("input:visible").count(),2);
 assert.ok(await p.locator("#installHere button").isVisible());
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await type(p,account);await click(p,"Crear cuenta y guardar");
 await linked(p,a,"Primera conversación de prueba");assert.equal(count(),before);
 assert.ok(!urls.some(url=>url.includes(a.s)||url.includes(account.password)||url.includes(account.email)));
 assert.equal(await p.evaluate(({s,pwd})=>JSON.stringify([localStorage,sessionStorage]).includes(pwd)||JSON.stringify([localStorage,sessionStorage]).includes(s),{s:a.s,pwd:account.password}),false);
 await post(p,"¿Cuánto cuesta el lifting?");await wait(p,"Lifting 2800 CUP");
 await click(p,"Volver");await p.locator(".crSavedRow").click();await wait(p,"Primera conversación de prueba");
 console.log("PASS direct sign-up from guest, two fields, no visible transfer, same history and follow-up, no new booking");
 const logged=client();assert.ok((await logged.auth.signInWithPassword(account)).data.session);
 assert.equal((await mine(logged))[0].id,a.room);
 const b=await fixture(p,"Cuenta ya iniciada","Ya tengo EDDELI");
 await wait(p,"Guardar en esta cuenta");assert.equal(await p.locator("#accountLabel").innerText(),account.email);
 assert.equal((await mine(logged)).length,1);assert.equal((await msg(b.s)).name,"Rosa QA");
 await click(p,"Guardar en esta cuenta");await linked(p,b,"Cuenta ya iniciada");
 assert.equal((await mine(logged)).length,2);
 const separate=await mobile(),q=await fixture(separate,"Acceso por contraseña");
 const noProof=await mobile();await noProof.goto(separate.url());await wait(noProof,"Si ya lo guardaste");
 assert.equal(await noProof.locator("input:visible").count(),0);
 await type(separate,{...account,password:"Incorrecta-20"});await click(separate,"Ya tengo cuenta · Entrar");await wait(separate,"Revisa el correo y la contraseña.");
 assert.equal(sql("select count(*) from private.eli_cita_pase where room='"+q.room+"'"),"0");
 await type(separate,account);await click(separate,"Ya tengo cuenta · Entrar");await linked(separate,q,"Acceso por contraseña");
 console.log("PASS existing session requires confirmation, copied link and wrong credentials cannot claim, existing login opens exact room");
 const alt=credentials();const created=await admin.createUser({...alt,email_confirm:true});assert.ok(created.data.user);
 const m=await fixture(p,"Cuenta distinta en teléfono compartido");
 await click(p,"Usar otra cuenta");await type(p,alt);await click(p,"Ya tengo cuenta · Entrar");await linked(p,m,"Cuenta distinta en teléfono compartido");
 assert.equal(sql("select uid from private.eli_cita_titular where room='"+m.room+"'"),created.data.user.id);
 assert.ok(!(await mine(logged)).some(x=>x.id===m.room));
 const dead=await fixture(p,"Cierre durante el registro");await wait(p,"Guardar en esta cuenta");
 await msg(dead.s,{finish:true});await click(p,"Guardar en esta cuenta");await wait(p,"Si ya lo guardaste");
 assert.equal(sql("select count(*) from private.eli_cita_titular where room='"+dead.room+"'"),"0");
 console.log("PASS switch accounts on a shared device, original profile excluded, closed guest denied during transfer");
 const pending=credentials(),u=await admin.createUser({...pending,email_confirm:false});assert.ok(u.data.user);
 const verify=await mobile(),v=await fixture(verify,"Antes de confirmar");
 await type(verify,pending);await click(verify,"Ya tengo cuenta · Entrar");
 await wait(verify,"Revisa tu correo y confirma tu cuenta.");
 assert.equal((await msg(v.s)).name,"Rosa QA");assert.equal(sql("select count(*) from private.eli_cita_titular where room='"+v.room+"'"),"0");
 const confirmed=await admin.updateUserById(u.data.user.id,{email_confirm:true});assert.ok(confirmed.data.user.email_confirmed_at);
 const tab=await verify.context().newPage();
 await tab.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
 await tab.goto(origin+"/whatseli/");await tab.locator("#email").fill(pending.email);await tab.locator("#password").fill(pending.password);await click(tab,"Entrar");
 await tab.locator(".crSaved").waitFor();await verify.bringToFront();await linked(verify,v,"Antes de confirmar");
 console.log("PASS unconfirmed identity refused, same verified email resumes in original tab after Auth confirmation in test stack");
}
