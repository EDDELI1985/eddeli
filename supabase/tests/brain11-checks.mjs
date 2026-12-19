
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
   const sent=page.waitForResponse(r=>r.url().endsWith("/functions/v1/whatseli-chat")&&r.request().method()==="POST",{timeout:45000});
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
const waitWindow=()=>new Promise(resolve=>setTimeout(resolve,62000));
const github="https://api.github.com/repos/EDDELI1985/eddeli/";
async function ui(fn){
 const app=await session(owner,"admin");
 try{await fn(app.send)}finally{await app.context.close()}
}
const webSource=/https:\/\/console\.groq\.com\/docs\/[a-z0-9_/-]*code[-_]execution/i;
const sample=[13,27,41,53,91];
const metrics=(reply)=>({web:webSource.test(reply),literal:reply.includes("Extractos comprobados"),language:/python/i.test(reply),paused:/pausa/.test(reply),failed:/no pude|incompleta/i.test(reply),quota:/cuota/i.test(reply),privacy:/tema público/.test(reply)});
const question="Investiga en internet: lenguaje compatible con Code Execution en Groq Docs y calcula con Python la mediana de la serie de control guardada";
test("8 - isolated saved series, verified median and public source in one reply",async()=>{
 await ui(async send=>{const saved=await send("Recuerda: serie de control = "+sample.join(", "));assert.ok(saved.reply.includes("Guardé tu instrucción"))});
 await ui(async send=>{
  const {reply}=await send(question);
  const median=/Mediana = 41\b/.test(reply);
  const resolved=/valor central/.test(reply);
  const source=reply.match(webSource)?.[0];
  const res=source&&await fetch(source,{redirect:"error"});
  const readable=res?.ok&&/\bPython\b/i.test(await res.text());
  const confirmed=reply.includes("Extractos comprobados")&&/Python/i.test(reply.split("Cálculo sobre")[0]);
  console.log("QA_COMBINED",{...metrics(reply),median,resolved,readable:!!readable,confirmed,requests:usage.length});
  assert.ok(median&&resolved&&confirmed&&readable&&usage.length===2&&usage[0].python&&usage[1].search&&!usage[1].privateQuery);
  assert.ok(usage.every(u=>u.model==="openai/gpt-oss-120b"&&u.http===200&&u.stop));
  assert.ok(!usage[0].search&&!usage[1].python);
 });
});
test("8 - duplicate labels prevent disclosure or guessing",async()=>ui(async send=>{
 const start=usage.length;
 assert.ok((await send("Recuerda: serie de control = 2, 4, 8")).reply.includes("Guardé tu instrucción"));
 const {reply}=await send(question);
 assert.ok(reply.includes("única nota")&&usage.length===start);
}));
test("9 - lose actual Groq API network access and recover using the live official catalog",async()=>{
 const revoked=once(edge,"isolated",{signal:AbortSignal.timeout(4000)});
 edge.kill("SIGUSR2");await revoked;
 await ui(async send=>{
  const start=usage.length;
  const {reply}=await send("Investiga en internet: rate limits en Groq Docs");
  const source=reply.match(/https:\/\/console\.groq\.com\/docs\/rate-limits\b/)?.[0];
  const page=source&&await fetch(source);
  const readable=page?.ok&&/rate limits/i.test(await page.text());
  const warned=/No pude verificar la fuente con el buscador/.test(reply);
  console.log("QA_RECOVERY",{readable:!!readable,warned,extra:usage.length-start});
  assert.ok(readable&&warned&&usage.length===start);
 });
});
after(()=>console.log("QA_TOTAL",usage.length,usage.reduce((a,b)=>a+b.tokens,0)));
