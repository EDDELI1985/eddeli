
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
test("5 and 11 - plan after closing Chromium, verify actual public EDDELI head in private report",async()=>{
 await ui(async send=>{job=(await send("Tarea V28 con informe: "+topic)).id});
 const tick=await fetch(edgeHealth+"/v27-worker",{method:"POST",headers:{"x-eli-worker-secret":workerSecret}});
 assert.equal(tick.status,200);
 const {processed}=await tick.json();
 const head=await fetch(github+"git/ref/heads/main");
 assert.equal(head.status,200);
 const sha=(await head.json()).object.sha;
 await ui(async send=>{
  const {reply}=await send("Estado tarea V28 "+job);
  const completed=reply.includes("informe privado guardado");
  console.log("QA_WORK",{processed,completed,match:reply.includes(sha),main:sha.slice(0,8)});
  assert.ok(completed&&processed===3&&reply.includes(sha)&&reply.includes(job));
 });
});
test("2 - simple question uses small model",async()=>ui(async send=>{
 const start=usage.length;
 const {reply}=await send("¿Cuánto es siete por ocho? Responde solo en cifras.");
 assert.ok(/\b56\b/.test(reply)&&usage[start]?.model?.endsWith("-20b")&&usage.length===start+1);
}));
test("1, 2 and 7 - constrained two-day plan from actual EDDELI change volume",async()=>ui(async send=>{
 const result=await fetch(github+"commits/main");
 assert.equal(result.status,200);
 const changes=(await result.json()).stats.total;
 assert.ok(changes>0);
 const start=usage.length;
 const {reply}=await send("Planifica un ejercicio de revisión con restricciones. Hay "+changes+" líneas cambiadas. Reparte todas en dos días enteros sin repetir. Minimiza la diferencia y asigna la mayor carga al primero si hay empate entre las opciones. Da los totales en cifras sin separador de miles, una línea por día con formato A = número y B = número, y comprueba la suma.");
 const a=Number(reply.match(/\bA\s*[=:]\s*(\d+)/i)?.[1]), b=Number(reply.match(/\bB\s*[=:]\s*(\d+)/i)?.[1]);
 console.log("QA_PLAN",{changes,a,b,...metrics(reply)});
 assert.ok(a===Math.ceil(changes/2)&&b===Math.floor(changes/2)&&usage[start]?.model?.endsWith("-120b"));
}));
test("4 - interpreter and independent numerical verification",async()=>ui(async send=>{
 const start=usage.length;
 const {reply}=await send("Calcula con Python suma, media y mediana: 25,3,7,9,16");
 console.log("QA_DATA",{...metrics(reply),verified:reply.includes("valores comprobados")});
 assert.ok(usage[start]?.python&&reply.includes("Suma = 60")&&reply.includes("Media = 12")&&reply.includes("Mediana = 9"));
}));
test("12 - sixth user message per minute blocked before provider",async()=>ui(async send=>{
 const start=usage.length;
 const {reply}=await send("¿Cuánto es ocho por ocho?",429);
 assert.ok(/minuto/.test(reply)&&usage.length===start);
}));
test("3 and 9 - search or live catalog fallback, verify original document",async()=>{
 await waitWindow();
 await ui(async send=>{
  const start=usage.length;
  const {reply}=await send("Investiga en internet: lenguaje compatible con Code Execution en Groq Docs");
  const source=reply.match(webSource)?.[0];
  const res=source&&await fetch(source,{redirect:"error"});
  const readable=res?.ok&&/\bPython\b/i.test(await res.text());
  console.log("QA_WEB",{...metrics(reply),readable:!!readable});
  assert.ok(readable&&usage[start]?.search&&reply.includes("Extractos comprobados")&&/Python/i.test(reply));
 });
});
test("8 - one instruction must use a saved series, online evidence and verified Python",async()=>{
 await ui(async send=>{const saved=await send("Recuerda: serie de control = "+sample.join(", "));assert.ok(saved.reply.includes("Guardé tu instrucción"))});
 await waitWindow();
 await ui(async send=>{
  const start=usage.length;
  const {reply}=await send("Investiga en internet: lenguaje compatible con Code Execution en Groq Docs y calcula con Python la mediana de la serie de control guardada");
  const median=/Mediana = 41\b/.test(reply);
  console.log("QA_COMBINED",{...metrics(reply),median,requests:usage.length-start});
  assert.ok(median&&webSource.test(reply)&&usage.slice(start).some(u=>u.python));
 });
});
test("12 - actual provider counters captured in isolated Postgres",()=>{
 const db=execFileSync("docker",["exec","supabase_db_eli-v27-ui-roles","psql","-X","-U","postgres","-d","postgres","-Atc","select http_status,remaining_requests,remaining_tokens from private.eli_groq_quota"]).toString().trim();
 const last=usage.at(-1);
 console.log("QA_TOTAL",usage.length,usage.reduce((a,b)=>a+b.tokens,0),db);
 assert.ok(last&&last.requests>=0&&last.remaining>=0&&db===[last.http,last.requests,last.remaining].join("|"));
});
