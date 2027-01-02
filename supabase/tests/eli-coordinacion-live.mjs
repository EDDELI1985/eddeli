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
const qaKey=process.env.ELI_QA_COORD_20270102;delete process.env.ELI_QA_COORD_20270102;
assert.ok(qaKey,"Se requiere la clave temporal");const live=!!qaKey;
const used=[];
const edge = spawn("deno", [
  "run", "--no-check", "--allow-net=127.0.0.1,localhost,0.0.0.0:8000,api.groq.com:443", "--allow-env",
  new URL("supabase/tests/eli-coordinacion-transport.mjs", root).pathname,
], {
  env: {
    PATH: process.env.PATH, SUPABASE_URL: api.origin, SUPABASE_ANON_KEY: anon,
    SUPABASE_SERVICE_ROLE_KEY: service, WHATSELI_REPRESENTATIVE_USER_ID: rep.id,
    WHATSELI_OWNER_EMAIL: owner.email, ELI_V27_ENABLED:"true", ELI_GENERAL_ENABLED:'true', ELI_DEPTH_ENABLED:'true', ELI_DIALOGUE_ENABLED:"true", ELI_ANALYSIS_ENABLED:"true", ELI_BRAIN_ENABLED:"true", ELI_CONTINUITY_ENABLED:"true", ...(live?{WHATSELI_GROQ_API_KEY:qaKey}:{}),
  },
  stdio: ["ignore", "pipe", "inherit"],
});
after(() => edge.kill());
createInterface({input:edge.stdout}).on("line",line=>{
 if(!line.startsWith('{"event":'))return;
 const event=JSON.parse(line);
 if(event.model){used.push(event);console.log("QA_MODEL",event.model,event.event,event.tool||event.purpose||"",event.tokens||event.usage,event.matched??event.complete??"")}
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
   assert.match(reply,check);
   await page.locator("#messages").getByText(check).last().waitFor({state:"visible"});
   console.log("QA_UI",msg,JSON.stringify(reply.slice(0,1350)));
   return reply;
  };
  const prompt="Quiero 12 citas en 7 días, no trabajo los domingos y escribe tres anuncios diferentes para Instagram";
  const verify=(text,n)=>{
   assert.doesNotMatch(text,/domingo \d|lunes \d/);
   assert.equal([...text.matchAll(/· (\d+)/g)].reduce((acc,m)=>acc+Number(m[1]),0),n);
   assert.equal(new Set([...text.matchAll(/«([^»]+)»/g)].map(m=>m[1])).size,3);
   assert.match(text,/Instagram/);
   assert.equal([...text.matchAll(/\d\d\/\d\d ·/g)].length,5);
  };
  verify(await turn(prompt,/para tu meta de 12/),12);
  verify(await turn("¿Y si fueran 18?",/para tu meta de 18/),18);
  const old=await turn("¿Qué habíamos decidido sobre el proyecto Brisa?",/sábado/i);
  assert.match(old,/sábado/i);
  if(live){
   const calculation=await turn("Calcula con Python el promedio de 10, 20, 30, 40 y 50",/Media = 30/);
   assert.match(calculation,/Python · 5/);
   const novel=await turn("Escribe tres ideas breves para enseñar fotografía con el móvil",/1[.)-] /);
   assert.equal([...novel.matchAll(/(?:^|\n|Dairovis, )[1-3][.)-] /g)].length,3);
   assert.equal(used.filter(e=>e.event==="eli_owner_choice").length,2);
   assert.ok(used.some(e=>e.purpose==="history"&&e.complete));
   assert.ok(used.some(e=>e.tool==="code_interpreter"&&e.matched));
   assert.ok(used.some(e=>e.event==="eli_brain"&&!e.tool&&e.complete));
  }else{
   await turn("Quiero 12 citas en 7 días, excepto los martes y viernes, máximo dos por día",/el límite es 8/);
   await turn("¿Cuánto da en promedio 10, 20, 30, 40 y 50?",/Media = 30/);
  }
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("#openChat").click();
  await page.locator("#messages").getByText(/para tu meta de 18/).last().waitFor();
  console.log("QA_UI verified reload. Live mode",live,"inference calls",used.length);
 }finally{await context.close()}
});
