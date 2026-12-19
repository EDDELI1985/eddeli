
const marker="Memoria temporal de validación "+randomUUID();
const topic="Consultar el último commit de GitHub de EDDELI";
let job, ownerRequest;
async function session(profile,role){
 const context=await browser.newContext({serviceWorkers:"block"});
 await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const page=await context.newPage();
 page.setDefaultTimeout(15000);
 await page.goto(origin+"/whatseli/",{waitUntil:"domcontentloaded"});
 await page.locator("#email").fill(profile.email);
 await page.locator("#password").fill(password);
 const roleCall=page.waitForResponse(r=>r.url().endsWith("/rpc/whatseli_admin_role")&&r.request().method()==="POST");
 await page.locator("#loginSubmit").click();
 const roleResult=await roleCall;
 assert.equal(roleResult.status(),200);
 assert.equal(await roleResult.json(),role);
 await page.locator("#inbox").waitFor({state:"visible"});
 const auth=roleResult.request().headers().authorization;
 assert.ok(auth?.startsWith("Bearer "));
 const headers={Authorization:auth,apikey:anon};
 await page.locator("#openChat").click();
 await page.locator("#message").waitFor({state:"visible"});
 async function send(text,expected=200){
   const sent=page.waitForResponse(r=>r.url().endsWith("/functions/v1/whatseli-chat")&&r.request().method()==="POST",{timeout:30000});
   await page.locator("#message").fill(text);await page.locator("#sendButton").click();
   const res=await sent;
   assert.equal(res.status(),expected);
   const payload=await res.json();
   if(expected===200){
    assert.ok(payload.reply);
    await page.locator("#messages").getByText(payload.reply.slice(0,35),{exact:false}).first().waitFor();
   }
   return {reply:payload.reply||payload.error,id:res.request().postDataJSON().request_id};
 }
 return {context,page,headers,send};
}
test("owner saves a unique memory and a task, signs out and closes WhatsEli",async()=>{
 const {context,page,send}=await session(owner,"admin");
 try{
  const saved=await send("Recuerda: "+marker);
  assert.match(saved.reply,/Guardé tu instrucción/);ownerRequest=saved.id;
  const queued=await send("Tarea V28 con informe: "+topic);
  assert.match(queued.reply,/pendiente de planificación/);job=queued.id;
  assert.ok(queued.reply.includes(job));
  await page.locator("#back").click();await page.locator("#tabProfile").click();
  const logout=page.waitForResponse(r=>r.url().includes("/auth/v1/logout")&&r.request().method()==="POST");
  await page.locator("#logout").click();assert.ok((await logout).ok());
  console.log("PASS owner authenticated, saved note, queued work and signed out via Auth");
 }finally{await context.close()}
});
test("fresh sign-in obtains private memory and the exact durable task ID",async()=>{
 assert.ok(job&&ownerRequest);
 const {context,send}=await session(owner,"admin");
 try{
  const recall=await send("¿Qué recuerdas?");
  assert.ok(recall.reply.includes(marker));
  console.log("PASS persisted memory retrieved by new request after sign-out");
  const check=await send("Estado tarea V28 "+job);
  assert.ok(check.reply.includes(job)&&check.reply.includes("pendiente de planificación"));
  console.log("PASS queued task survives browser closure, no worker run in this check");
 }finally{await context.close()}
});
for(const [profile,role] of [[rep,"representative"],[client,"client"]]){
 test(role+" authenticated denial on actual owner records",async()=>{
  assert.ok(job&&ownerRequest);
  const {context,page,headers,send}=await session(profile,role);
  try{
   assert.equal(await page.getByText(marker,{exact:false}).count(),0);
   const check=await context.request.get(origin+"/rest/v1/whatseli_messages?select=body&request_id=in.("+job+","+ownerRequest+")",{headers});
   assert.equal(check.status(),200);assert.deepEqual(await check.json(),[]);
   const mem=await context.request.post(origin+"/rest/v1/rpc/eli_memory_recent",{headers,data:{}});
   assert.equal(mem.status(),403);
   const blocked=await send("Estado tarea V28 "+job,403);
   assert.match(blocked.reply,/acceso de la propietaria/i);
   console.log("PASS "+role+" RLS isolated, memory 403, owner task 403");
  }finally{await context.close()}
 });
}
