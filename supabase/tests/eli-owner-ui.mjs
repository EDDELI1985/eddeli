import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test, after } from "node:test";

const deps = process.env.ELI_V27_UI_DEPS;
const require = createRequire(deps + "/package.json");
const { chromium } = require("playwright");
const api = new URL(process.env.API_URL);
assert.ok(["localhost", "127.0.0.1"].includes(api.hostname));
const anon = process.env.ANON_KEY;
const service = process.env.SERVICE_ROLE_KEY;
assert.ok(anon && service);
const password=process.env.TEST_PASSWORD;
const owner={email:"owner-v27@example.test"},rep={id:randomUUID()};
const root=new URL("../../",import.meta.url);
const qaKey=process.env.ELI_QA_GROQ_BRAIN_GENERAL;delete process.env.ELI_QA_GROQ_BRAIN_GENERAL;
assert.ok(qaKey);
const used=[];
const edge = spawn("deno", [
  "run", "--no-check", "--allow-net=127.0.0.1,localhost,0.0.0.0:8000,api.groq.com:443", "--allow-env",
  new URL("supabase/tests/eli-owner-transport.mjs", root).pathname,
], {
  env: {
    PATH: process.env.PATH, SUPABASE_URL: api.origin, SUPABASE_ANON_KEY: anon,
    SUPABASE_SERVICE_ROLE_KEY: service, WHATSELI_REPRESENTATIVE_USER_ID: rep.id,
    WHATSELI_OWNER_EMAIL: owner.email, ELI_V27_ENABLED:"true", ELI_DIALOGUE_ENABLED:"true", QA_CASE:process.env.QA_CASE, ELI_GENERAL_ENABLED:"true", ELI_ANALYSIS_ENABLED:"true", ELI_BRAIN_ENABLED:"true", ELI_CONTINUITY_ENABLED:"true", WHATSELI_GROQ_API_KEY:qaKey,
  },
  stdio: ["ignore", "pipe", "inherit"],
});
after(() => edge.kill());
createInterface({input:edge.stdout}).on("line",line=>{
 if(line.startsWith('{"event":"eli_brain_rewrite"')){const r=JSON.parse(line);console.log("QA_REWRITE",r.model,r.tokens)}
 if(line.startsWith('{"event":"eli_owner_choice"')||line.startsWith('{"event":"eli_brain"')){
  const result=JSON.parse(line);
  const n=result.usage??result.tokens;
  if(n>0&&result.complete!==false){used.push(n);console.log("REAL_GROQ",result.model,n)}
 }
});
const edgeHealth = "http://127.0.0.1:8000/functions/v1/whatseli-chat";
let edgeReady = false;
for (let attempt = 0; attempt < 30 && edge.exitCode === null; attempt++) {
  try {
    const response = await fetch(edgeHealth, { signal: AbortSignal.timeout(600) });
    await response.body?.cancel();
    if (response.status === 405) { edgeReady = true; break; }
  } catch {
    // The local port may not be listening during Deno startup.
  }
  await new Promise(resolve => setTimeout(resolve, 300));
}
if (!edgeReady) edge.kill();
assert.ok(edgeReady, "Candidate's local Edge HTTP route is ready");

const original = await readFile(new URL("whatseli/index.html", root), "utf8");
const SDK = await readFile(require.resolve("@supabase/supabase-js/package.json").replace(/package\.json$/, "dist/umd/supabase.js"));
const giftArt = await readFile(new URL("eli-gift-card-artwork.js", root));
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, origin);
    if (url.pathname === "/whatseli/") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(original
        .replaceAll("https://ywkqfmxtceyktovyzhbt.supabase.co", origin)
        .replaceAll("sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf", anon)
        .replace("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2", "/sdk.js"));
      return;
    }
    if (url.pathname === "/sdk.js" || url.pathname === "/eli-gift-card-artwork.js") {
      res.setHeader("Content-Type", "application/javascript");
      res.end(url.pathname === "/sdk.js" ? SDK : giftArt);
      return;
    }
    const candidatePath = url.pathname === "/functions/v1/whatseli-chat";
    if (!candidatePath && !/^\/(auth|rest)\/v1\//.test(url.pathname)) {
      res.writeHead(404).end();
      return;
    }
    const target = new URL(url.pathname + url.search, candidatePath ? "http://127.0.0.1:8000" : api);
    const headers = new Headers();
    for (const name of ["authorization", "apikey", "content-type", "accept", "prefer", "range", "range-unit", "x-client-info"]) {
      if (req.headers[name]) headers.set(name, req.headers[name]);
    }
    const incoming = [];
    for await (const chunk of req) incoming.push(chunk);
    const upstream = await fetch(target, { method: req.method, headers, body: incoming.length ? Buffer.concat(incoming) : undefined });
    for (const name of ["content-type", "content-range", "range-unit", "location"]) {
      if (upstream.headers.has(name)) res.setHeader(name, upstream.headers.get(name));
    }
    res.writeHead(upstream.status).end(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    res.writeHead(502).end("Local validation proxy failed");
  }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
const browser = await chromium.launch({ executablePath: process.env.ELI_V27_BROWSER });
after(() => browser.close());


import {createInterface} from "node:readline";
test("Owner UI through Supabase Auth and deployed-style Deno handler",async()=>{
 const context=await browser.newContext({serviceWorkers:"block"});
 try{
  await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const page=await context.newPage();
  page.setDefaultTimeout(18000);
  await page.goto(origin+"/whatseli/",{waitUntil:"domcontentloaded"});
  await page.locator("#email").fill(owner.email);
  await page.locator("#password").fill(password);
  const auth=page.waitForResponse(r=>r.url().endsWith("/rpc/whatseli_admin_role")&&r.request().method()==="POST");
  await page.locator("#loginSubmit").click();
  assert.equal(await (await auth).json(),"admin");
  await page.locator("#openChat").click();
  const turn=async(msg,check)=>{
   await page.locator("#message").fill(msg);
   const answer=page.waitForResponse(r=>r.url()===origin+"/functions/v1/whatseli-chat"&&r.request().method()==="POST");
   await page.locator("#sendButton").click();
   const r=await answer;
   assert.equal(r.status(),200);
   const {reply}=await r.json();
   console.log("QA_UI",process.env.QA_CASE,msg,JSON.stringify(reply.slice(0,600)));
   assert.match(reply,check);
   await page.locator("#messages").getByText(check).last().waitFor({state:"visible"});

   return reply;
  };
  const variant=process.env.QA_CASE;
  const question="¿Qué beneficios tiene aprender italiano para viajar? Dame dos ejemplos.";
  if(variant==="before"){
   await turn(question,/./);
   assert.equal(used.length,1);
  }else if(variant==="dialogue"){
   const explain=await turn(question,/italia|viaj|hotel|restaurante|tren|comida|alojamiento/i);
   assert.doesNotMatch(explain,/Club ELI|Consulta privada|diagnóstico|No pude identificar/i);
   const one=await turn("Ahora dímelo en una frase de hasta 25 palabras, solo el texto.",/italia|viaj|hotel|restaurante|tren|comida|alojamiento/i);
   assert.ok(one.trim().split(/\s+/).length<=25);assert.doesNotMatch(one,/^Dairovis,/);
   const course=await turn("Crea un plan de estudio para aprender fotografía en tres días con el móvil.",/foto|móvil|cámara|luz/i);
   assert.match(course,/3|tres|tercer/i);assert.doesNotMatch(course,/tarea registrada|italiano|Consulta privada/i);
   const logic=await turn("Explícame el problema con un ejemplo sencillo. Una caja lleva 6 libros. Para transportar 37 libros, ¿cuántas cajas necesito como mínimo y por qué?",/7|siete/i);
   assert.match(logic,/36|treinta y seis|6\s*[x×*]\s*6|sobr|resta|queda/i);
   assert.doesNotMatch(logic,/Consulta privada|diagnóstico integral/i);
   assert.equal(used.length,4);
  }else if(variant==="ambiguity"){
   const energy=await turn("¿Cuáles son los beneficios de ahorrar energía en casa? Explícamelo sin palabras técnicas.",/energ|electric|gasta|factura|luz/i);
   assert.doesNotMatch(energy,/Club ELI|Consulta privada|diagnóstico/i);
   const mini=await turn("Hazme un curso rápido de ventas con un ejercicio para empezar.",/venta|cliente|producto|comprador/i);
   assert.match(mini,/ejercicio|pr[aá]ctica|practica|intenta/i);
   assert.doesNotMatch(mini,/Consulta privada|Academia ELI|límite de peticiones|energía en casa/i);
   assert.equal(used.length,2);
  }else{
   await turn("Últimamente veo pocas clientas, ¿qué puedo hacer sin gastar dinero?",/Antes de gastar dinero/).then(r=>assert.match(r,/De 12 horarios/));
   await turn("Me gustaría conseguir 12 citas en una semana",/para tu meta de 12/);
   const changed=await turn("¿Y si fueran 18?",/para tu meta de 18/);
   assert.equal([...changed.matchAll(/· (\d+)/g)].reduce((n,m)=>n+Number(m[1]),0),18);
   assert.equal(used.length,3);
   await page.reload({waitUntil:"domcontentloaded"});
   await page.locator("#openChat").click();
   await page.locator("#messages").getByText(/para tu meta de 18/).last().waitFor();
   console.log("QA_UI saved revision after reload");
  }
  console.log("QA_TOTAL",variant,used.length,used.reduce((s,n)=>s+n,0));
 }finally{await context.close()}
});
