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
const qaKey=process.env.ELI_QA_GROQ_PLAN;delete process.env.ELI_QA_GROQ_PLAN;
assert.ok(qaKey);
const used=[];
const edge = spawn("deno", [
  "run", "--no-check", "--allow-net=127.0.0.1,localhost,0.0.0.0:8000,api.groq.com:443", "--allow-env",
  new URL("supabase/tests/eli-owner-transport.mjs", root).pathname,
], {
  env: {
    PATH: process.env.PATH, SUPABASE_URL: api.origin, SUPABASE_ANON_KEY: anon,
    SUPABASE_SERVICE_ROLE_KEY: service, WHATSELI_REPRESENTATIVE_USER_ID: rep.id,
    WHATSELI_OWNER_EMAIL: owner.email, ELI_V27_ENABLED:"true", ELI_DIALOGUE_ENABLED:"true", ELI_ANALYSIS_ENABLED:"true", ELI_BRAIN_ENABLED:"true", ELI_CONTINUITY_ENABLED:"true", WHATSELI_GROQ_API_KEY:qaKey,
  },
  stdio: ["ignore", "pipe", "inherit"],
});
after(() => edge.kill());
createInterface({input:edge.stdout}).on("line",line=>{
 if(line.startsWith('{"event":"eli_owner_choice"')){
  const result=JSON.parse(line);
  if(result.model==="openai/gpt-oss-120b"&&result.usage>0){used.push(result.usage);console.log("REAL_GROQ",result.model,result.usage)}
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
   assert.match(reply,check);
   await page.locator("#messages").getByText(check).last().waitFor({state:"visible"});
   console.log("QA_UI",msg,JSON.stringify(reply.slice(0,480)));
   return reply;
  };
  const initial=used.length;
  const recalled=await turn("Retoma lo de las ofertas",/comparábamos opciones para promoción/);
  assert.match(recalled,/dos horarios/);assert.doesNotMatch(recalled,/aviso privado|sorteo/);
  await turn("Qué aprendiste de mis reservas",/Cambiaría de estrategia/);
  await turn("Pronóstico de reservas",/Error medio histórico/);
  const plan=await turn("Plan para conseguir 12 reservas en 7 días",/para tu meta de 12/);
  assert.match(plan,/Borrador para compartir/);
  assert.equal([...plan.matchAll(/· (\d+)/g)].reduce((n,m)=>n+Number(m[1]),0),12);
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("#openChat").click();
  await page.locator("#messages").getByText(/para tu meta de 12/).last().waitFor();
  console.log("QA_UI saved plan after reload");
  assert.equal(used.length-initial,4);
  console.log("QA_TOTAL",used.length,used.reduce((s,n)=>s+n,0));
 }finally{await context.close()}
});
