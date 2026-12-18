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
const password = randomBytes(24).toString("base64url");
const reportId = randomUUID();
const privateMarker = "INFORME ADMINISTRATIVO SINTÉTICO V27 " + randomUUID();
const root = new URL("../../", import.meta.url);

async function createUser(role) {
  const email = role + "-v27@example.test";
  const result = await fetch(new URL("/auth/v1/admin/users", api), {
    method: "POST",
    headers: { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  assert.ok([200, 201].includes(result.status), role + " synthetic Auth account returned " + result.status);
  const user = await result.json();
  assert.match(user.id, /^[a-f0-9-]{36}$/);
  return { id: user.id, email };
}

const [owner, rep, client] = await Promise.all(["owner", "representative", "client"].map(createUser));
const acknowledgement = role => "Mensaje de prueba visible para " + role;
execFileSync("docker", ["exec", "-i", "supabase_db_eli-v27-ui-roles", "psql", "-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"], {
  input: `
    insert into public.profiles values ('${owner.id}','admin','approved'),('${rep.id}','student','approved'),('${client.id}','student','approved');
    insert into private.whatseli_staff_reminders values ('${rep.id}',false,true);
    insert into public.whatseli_contacts values ('${owner.id}','Propietaria de prueba',null),('${rep.id}','Representante de prueba',null),('${client.id}','Clienta de prueba',null);
    insert into public.whatseli_profile_details values ('${rep.id}',null,false,false),('${client.id}',null,false,false);
    insert into public.whatseli_messages(user_id,request_id,sender,body) values
      ('${owner.id}','${reportId}','eli','${privateMarker}'),
      ('${rep.id}',gen_random_uuid(),'eli','${acknowledgement("representante")}'),
      ('${client.id}',gen_random_uuid(),'eli','${acknowledgement("clienta")}');
  `,
  stdio: ["pipe", "ignore", "inherit"],
});

const edge = spawn("deno", [
  "run", "--no-check", "--allow-net", "--allow-env",
  new URL("supabase/functions/whatseli-chat/index.ts", root).pathname,
], {
  env: {
    PATH: process.env.PATH, SUPABASE_URL: api.origin, SUPABASE_ANON_KEY: anon,
    SUPABASE_SERVICE_ROLE_KEY: service, WHATSELI_REPRESENTATIVE_USER_ID: rep.id,
    WHATSELI_OWNER_EMAIL: owner.email, ELI_V27_ENABLED: "true",
  },
  stdio: ["ignore", "inherit", "inherit"],
});
after(() => edge.kill());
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

for (const fixture of [
  { profile: rep, role: "representative", label: "representante" },
  { profile: client, role: "client", label: "clienta" },
]) {
  test("WhatsEli · " + fixture.label + " entra sin acceso administrativo privado", async () => {
    const context = await browser.newContext({ serviceWorkers: "block" });
    try {
      await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.goto(origin + "/whatseli/", { waitUntil: "domcontentloaded" });
      await page.locator("#email").fill(fixture.profile.email);
      await page.locator("#password").fill(password);
      const roleCall = page.waitForResponse(r => r.url().endsWith("/rpc/whatseli_admin_role") && r.request().method() === "POST");
      await page.locator("#loginSubmit").click();
      const resolved = await roleCall;
      assert.equal(resolved.status(), 200);
      assert.equal(await resolved.json(), fixture.role);
      await page.locator("#inbox").waitFor({ state: "visible" });
      if (fixture.role === "representative") {
        await page.locator("#tabAdmin").click();
        await page.getByText("Representante autorizada · ELI BEAUTY STUDIO", { exact: true }).waitFor();
        assert.equal(await page.locator("#adminEliShortcuts").isVisible(), false);
        assert.equal(await page.locator("#agendaCheckinSettings").isVisible(), false);
        await page.locator("#tabChats").click();
      } else {
        assert.equal(await page.locator("#tabAdmin").isVisible(), false);
        assert.equal(await page.locator("#adminView").isVisible(), false);
      }
      const historyCall = page.waitForResponse(r => r.url().includes("/rest/v1/whatseli_messages") && r.url().includes("sender%2Cbody"));
      await page.locator("#openChat").click();
      const history = await historyCall;
      assert.equal(history.status(), 200);
      await page.locator("#messages").getByText(acknowledgement(fixture.label), { exact: true }).waitFor();
      assert.equal(await page.getByText(privateMarker, { exact: true }).count(), 0);

      // Query only the synthetic notice with the same test browser session.
      const headers = {
        Authorization: history.request().headers().authorization,
        apikey: anon,
      };
      assert.ok(headers.Authorization?.startsWith("Bearer "));
      const direct = await context.request.get(origin + "/rest/v1/whatseli_messages?select=body&request_id=eq." + reportId, { headers });
      assert.equal(direct.status(), 200);
      assert.deepEqual(await direct.json(), []);
      const directRpc = await context.request.post(origin + "/rest/v1/rpc/eli_v27_chat", {
        headers, data: { p_actor: owner.id, p_action: "status", p_id: reportId },
      });
      assert.ok([401, 403, 404].includes(directRpc.status()), "privileged RPC must remain inaccessible");

      const blockedCall = page.waitForResponse(r => r.url() === origin + "/functions/v1/whatseli-chat" && r.request().method() === "POST");
      await page.locator("#message").fill("Estado tarea V27 " + reportId);
      await page.locator("#sendButton").click();
      const blocked = await blockedCall;
      assert.equal(blocked.status(), 403);
      assert.match((await blocked.json()).error, /acceso de la propietaria/i);
      await page.getByText(/requieren acceso de la propietaria/i).first().waitFor();
      assert.equal(await page.getByText(privateMarker, { exact: true }).count(), 0);
    } finally {
      await context.close();
    }
  });
}
