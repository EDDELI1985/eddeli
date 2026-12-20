import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { after, test } from "node:test";

const require = process.env.ELI_V27_TEST_DEPS
  ? createRequire(process.env.ELI_V27_TEST_DEPS + "/package.json")
  : createRequire(import.meta.url);
const { PGlite } = require("@electric-sql/pglite");

const db = new PGlite();
after(() => db.close());
const id = () => crypto.randomUUID();
const owner = id();
const rep = "3dd8921c-e688-4def-bfba-c2969f0fd1b7";
const client = id();
const sha = "a".repeat(40);
const secret = "local-worker-secret-".repeat(2);
const url = "https://local.example/functions/v1/whatseli-chat";
let plan = { supported: true, tools: ["agenda", "academia", "github"] };
let clubVerified = true;
let plannerPayloads = [];
let edge;

await db.exec(`
  create role anon;
  create role authenticated;
  create role service_role;
  create schema private;
  create schema auth;
  create schema vault;
  create schema cron;
  create schema net;
  create table auth.users(id uuid primary key);
  create table private.owner(id uuid);
  insert into private.owner values ('${owner}');
  insert into auth.users values ('${owner}'), ('${rep}'), ('${client}');
  create table public.courses(id integer);
  insert into public.courses values (1),(2);
  create table public.enrollments(id integer);
  insert into public.enrollments values (1);
  create table public.whatseli_messages(user_id uuid, request_id uuid, sender text, body text,
    unique(user_id,request_id,sender));
  create table private.fixture(club_verified boolean);
  insert into private.fixture values (true);
  create function private.eli_owner_id() returns uuid language sql
    stable as 'select id from private.owner';
  create function private.eli_booking_evidence(date,date,timestamp,boolean) returns jsonb language sql
    as 'select jsonb_build_object(''club_verified'', club_verified, ''days'', jsonb_build_object($1::text,
    jsonb_build_object(''pending'', 3, ''completed'', 2, ''to_confirm'', 1, ''customer'', ''DO NOT PERSIST'')))
    from private.fixture';
  create function private.eli_send_private_notice(event_key text, message_body text)
    returns boolean language sql as $$
    with sent as (
      insert into public.whatseli_messages (user_id, request_id, sender, body)
      select id,md5('eli-private-notice:' || id || ':' || event_key)::uuid,'eli',message_body
        from private.owner on conflict do nothing returning 1
    ) select exists(select 1 from sent)
    $$;
  create table cron.job(name text, schedule text, command text);
  create function cron.schedule(text,text,text) returns bigint language sql
    as 'insert into cron.job values ($1,$2,$3) returning 1::bigint';
  create table vault.decrypted_secrets(name text, decrypted_secret text);
  create table net.requests(url text, body jsonb, headers jsonb, timeout int);
  create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int)
    returns bigint language sql as 'insert into net.requests values ($1,$2,$3,$4) returning 1::bigint';
`);
await db.exec(await readFile(new URL("../migrations/20261218073244_eli_v27_persistent_tasks.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../migrations/20261218183000_eli_v27_auto_private_delivery.sql", import.meta.url), "utf8"));

async function serviceRpc(name, args) {
  const values = name === "eli_v27_chat"
    ? [args.p_actor, args.p_action, args.p_id, args.p_objective, args.p_notify]
    : [args.p_action, args.p_id ?? null, args.p_lease ?? null, args.p_data == null ? null : JSON.stringify(args.p_data)];
  const sig = name === "eli_v27_chat" ? "$1,$2,$3,$4,$5" : "$1,$2,$3,$4";
  const result = await db.query(`select public.${name}(${sig}) as result`, values);
  return result.rows[0].result;
}

const env = new Map([
  ["SUPABASE_URL", "https://local.example"], ["SUPABASE_ANON_KEY", "local-anon"],
  ["SUPABASE_SERVICE_ROLE_KEY", "local-service"], ["WHATSELI_GROQ_API_KEY", "local-groq"],
  ["ELI_V27_ENABLED", "true"], ["ELI_V27_WORKER_SECRET", secret],
]);
globalThis.Deno = { env: { get: name => env.get(name) }, serve: handler => { edge = handler; } };
globalThis.fetch = async (input, init = {}) => {
  const address = new URL(input);
  const headers = new Headers(init.headers);
  const token = headers.get("Authorization");
  const user = token?.split(" ")[1];
  if (address.hostname === "api.groq.com") {
    assert.equal(token, "Bearer local-groq");
    assert.equal(init.redirect, "error");
    plannerPayloads.push(JSON.parse(init.body));
    return Response.json({ choices: [{ message: { content: JSON.stringify(plan) } }] });
  }
  if (address.hostname === "api.github.com") {
    assert.equal(address.pathname, "/repos/EDDELI1985/eddeli/git/ref/heads/main");
    assert.equal(token, null);
    assert.equal(init.redirect, "error");
    return Response.json({ ref: "refs/heads/main", object: { sha, type: "commit" } });
  }
  if (address.pathname === "/auth/v1/user") {
    if (![owner, rep, client].includes(user)) return Response.json({}, { status: 401 });
    return Response.json({ id: user, email_confirmed_at: "2026-12-01",
      email: user === owner ? "beautyelistudio@gmail.com" : "fixture@example.test" });
  }
  if (address.pathname.endsWith("/whatseli_contacts")) return Response.json([{ user_id: "fixture" }]);
  if (address.pathname.endsWith("/whatseli_messages")) {
    if (init.method === "POST") {
      for (const row of JSON.parse(init.body)) {
        await db.query("insert into public.whatseli_messages values ($1,$2,$3,$4) on conflict do nothing",
          [row.user_id, row.request_id, row.sender, row.body]);
      }
    }
    return Response.json([]);
  }
  if (address.pathname.endsWith("/whatseli_admin_role")) {
    return Response.json(user === owner ? "admin" : user === rep ? "representative" : "client");
  }
  if (address.pathname.includes("/rpc/eli_v27_")) {
    assert.equal(token, "Bearer local-service");
    try {
      return Response.json(await serviceRpc(address.pathname.split("/").at(-1), JSON.parse(init.body)));
    } catch (error) {
      if (error.code === "42501") return Response.json({}, { status: 403 });
      throw error;
    }
  }
  throw Error("Unexpected request " + address);
};
await import("../functions/whatseli-chat/index.ts");

const command = (message, actor = owner, request_id = id()) => edge(new Request(url, {
  method: "POST", headers: { Authorization: "Bearer " + actor },
  body: JSON.stringify({ message, request_id }),
}));
const tick = (workerSecret = secret) => edge(new Request(url + "/v27-worker", {
  method: "POST", headers: workerSecret ? { "x-eli-worker-secret": workerSecret } : {},
}));
const work = (action, job, data) => serviceRpc("eli_v27_worker", {
  p_action: action, p_id: job?.id, p_lease: job?.lease, p_data: data,
});
const record = async task => (await db.query("select * from private.eli_v27_tasks where id=$1", [task])).rows[0];
const ready = task => db.query("update private.eli_v27_tasks set ready_at=now() where id=$1", [task]);
const notices = async task => Number((await db.query(
  "select count(*) from public.whatseli_messages m join private.eli_v27_tasks t on m.request_id=t.report_id and m.user_id=t.actor where m.user_id=$1 and t.id=$2 and m.sender='eli' and strpos(m.body,t.id::text)>0",
  [owner, task])).rows[0].count);

test("el acceso de los tres perfiles y la autenticación del trabajador pasan por el chat", async () => {
  assert.equal((await command("Tarea V27: academia", rep)).status, 403);
  assert.equal((await command("Tarea V27: academia", client)).status, 403);
  assert.equal((await command("Tarea V27: academia", "invalid")).status, 401);
  assert.equal((await tick(null)).status, 403);
  assert.equal((await tick("wrong-secret")).status, 403);
  env.set("ELI_V27_ENABLED", "false");
  assert.equal((await command("Tarea V27: academia")).status, 503);
  assert.equal((await tick()).status, 403);
  env.set("ELI_V27_ENABLED", "true");
  for (const actor of [rep, client]) assert.equal((await command("hola", actor)).status, 200);
  assert.equal((await db.query("select count(*) from private.eli_v27_tasks")).rows[0].count, 0);
});

test("Postgres solo concede las RPC al servicio y vuelve a comprobar al actor", async () => {
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    try {
      await assert.rejects(db.query("select public.eli_v27_worker('claim')"), { code: "42501" });
      await assert.rejects(db.query("select public.eli_v27_chat($1,'enqueue',$2,'agenda',false)", [owner, id()]), { code: "42501" });
      await assert.rejects(db.query("select * from private.eli_v27_tasks"), { code: "42501" });
    } finally { await db.exec("reset role"); }
  }
  await db.exec("set role service_role");
  try {
    assert.equal((await db.query("select public.eli_v27_worker('claim') as job")).rows[0].job, null);
    await assert.rejects(db.query("select public.eli_v27_chat($1,'enqueue',$2,'agenda',false)", [rep, id()]), { code: "42501" });
    await assert.rejects(db.query("select * from private.eli_v27_tasks"), { code: "42501" });
  } finally { await db.exec("reset role"); }
});

test("cron registra el trabajo y exige configuración antes de despacharlo", async () => {
  assert.deepEqual((await db.query("select name,schedule from cron.job")).rows,
    [{ name: "eli-v27-tasks", schedule: "* * * * *" }]);
  const task = id();
  assert.equal((await command("Tarea V27: academia", owner, task)).status, 200);
  await db.query("select private.eli_v27_dispatch()");
  assert.equal((await db.query("select count(*) from net.requests")).rows[0].count, 0);
  await db.query("insert into vault.decrypted_secrets values ('eli_v27_worker_url',$1),('eli_v27_worker_secret',$2),('eli_v27_worker_gateway','local-gateway')", [url + "/v27-worker", secret]);
  await db.query("select private.eli_v27_dispatch()");
  const { url: target, headers, timeout } = (await db.query("select * from net.requests")).rows[0];
  assert.equal(target, url + "/v27-worker");
  assert.equal(headers.Authorization, "Bearer local-gateway");
  assert.equal(headers["x-eli-worker-secret"], secret);
  assert.equal(timeout, 45000);
  await command("Cancela tarea V27 " + task);
});

test("la tarea retoma los pasos y entrega el informe solicitado sin aprobación adicional", async () => {
  const task = id();
  await command("Tarea V27 con informe: resume agenda de hoy, academia y commit de main", owner, task);
  await command("Tarea V27: cambiar el objetivo", owner, task);
  assert.match((await record(task)).objective, /resume agenda/);
  assert.equal((await tick()).status, 200);
  assert.equal((await record(task)).cursor, 2);
  assert.equal((await notices(task)), 0);
  assert.equal((await tick()).status, 200);
  const waiting = await record(task);
  assert.equal(waiting.status, "completed");
  assert.ok(waiting.approved_at);
  assert.deepEqual(waiting.evidence.map(x => x.tool), ["agenda", "academia", "github"]);
  assert.deepEqual(waiting.evidence[1].data, { courses: 2, enrollments: 1 });
  assert.equal(waiting.evidence[2].data.sha, sha);
  assert.ok(!JSON.stringify(waiting.evidence).includes("DO NOT PERSIST"));
  assert.equal(plannerPayloads.at(-1).model, "openai/gpt-oss-20b");
  assert.ok(!JSON.stringify(plannerPayloads.at(-1)).includes("DO NOT PERSIST"));
  assert.equal((await command("Aprueba tarea V27 " + task, rep)).status, 403);
  assert.equal(await notices(task), 1);
  const before = await (await command("Estado tarea V27 " + task)).json();
  assert.match(before.reply, /Completada · informe privado guardado/);
  await command("Aprueba tarea V27 " + task);
  await command("Aprueba tarea V27 " + task);
  await tick();
  await tick();
  const complete = await record(task);
  assert.equal(complete.status, "completed");
  assert.ok(complete.report_id);
  assert.equal(await notices(task), 1);
  assert.equal((await db.query("select count(*) from public.whatseli_messages where request_id=$1 and user_id<>$2", [complete.report_id, owner])).rows[0].count, 0);
});

test("la autocorrección no ejecuta nombres de herramientas inválidos", async () => {
  const task = id();
  plan = { supported: true, tools: ["agenda", "https://example.test/invalid"] };
  await command("Tarea V27: revisa la academia", owner, task);
  await tick();
  assert.equal((await record(task)).last_error, "invalid_plan");
  assert.equal((await record(task)).cursor, 0);
  await ready(task);
  plan = { supported: true, tools: ["academia"] };
  await tick();
  assert.match(JSON.parse(plannerPayloads.at(-1).messages[1].content).correction, /Corrígelo/);
  assert.equal((await record(task)).status, "completed");
  assert.equal(await notices(task), 1);
});

test("una fuente incompleta agota los reintentos sin afirmar que el paso se verificó", async () => {
  const task = id();
  plan = { supported: true, tools: ["agenda"] };
  clubVerified = false;
  await db.query("update private.fixture set club_verified=$1", [clubVerified]);
  await command("Tarea V27: ¿cuántas citas hay hoy?", owner, task);
  for (let attempt = 1; attempt <= 3; attempt++) {
    await tick();
    const current = await record(task);
    assert.equal(current.attempts, attempt);
    assert.equal(current.evidence.length, 0);
    if (attempt < 3) await ready(task);
  }
  assert.equal((await record(task)).status, "failed");
  assert.equal(await notices(task), 0);
  const failures = async () => (await db.query("select count(*) from public.whatseli_messages where request_id=md5($1)::uuid and sender=\'eli\'", ["eli-private-notice:" + owner + ":v27-task-failure:" + task])).rows[0].count;
  assert.equal(await failures(), 1);
  await tick();
  assert.equal(await failures(), 1);
  await db.query("update private.fixture set club_verified=true");
});

test("un trabajador con lease anterior pierde acceso al guardar y la cancelación lo bloquea", async () => {
  const task = id();
  await command("Tarea V27: cursos", owner, task);
  const first = await work("claim");
  assert.equal(first.id, task);
  assert.equal(await work("claim"), null);
  await db.query("update private.eli_v27_tasks set lease_until=now()-interval '1 second' where id=$1", [task]);
  const recovered = await work("claim");
  assert.notEqual(first.lease, recovered.lease);
  assert.equal(await work("plan", first, ["academia"]), null);
  await assert.rejects(work("plan", recovered, ["academia","academia"]), { code: "22023" });
  await command("Cancela tarea V27 " + task);
  assert.equal(await work("plan", recovered, ["academia"]), null);
  assert.equal((await record(task)).status, "cancelled");
});

test("la revocación después de aprobar impide que se guarde el informe", async () => {
  const task = id();
  plan = { supported: true, tools: ["academia"] };
  await command("Tarea V27 con informe: total de cursos", owner, task);
  const planner = await work("claim");
  assert.equal(planner.id, task);
  await work("plan", planner, ["academia"]);
  const reading = await work("claim");
  assert.equal(reading.id, task);
  await work("evidence", reading, await work("internal", reading));
  assert.equal((await record(task)).status, "queued");
  const claimed = await work("claim");
  await db.query("delete from private.owner");
  assert.equal(await work("report", claimed, "Informe privado ELI V27 · " + task), null);
  assert.equal((await record(task)).last_error, "permission");
  assert.equal(await notices(task), 0);
  await db.query("insert into private.owner values ($1)", [owner]);
});

test("los objetivos fuera del catálogo quedan detenidos", async () => {
  const task = id();
  plan = { supported: false, tools: [] };
  await command("Tarea V27: agenda de mañana", owner, task);
  await tick();
  assert.equal((await record(task)).status, "failed");
  assert.equal((await record(task)).last_error, "unsupported");
});

test("una aprobación vencida queda bloqueada y el cron omite las aprobaciones vigentes", async () => {
  // Clear a completed fixture from the hourly count so this scenario can enqueue.
  await db.query("update private.eli_v27_tasks set created_at=now()-interval '2 hours' where status='completed'");
  const task = id();
  plan = { supported: true, tools: ["academia"] };
  await command("Tarea V27 con informe: total de cursos", owner, task);
  // Simulate a historical task created before explicit report intent was recorded.
  await db.query("update private.eli_v27_tasks set approved_at=null where id=$1", [task]);
  await tick();
  assert.equal((await record(task)).status, "approval");
  const count = async () => (await db.query("select count(*) from net.requests")).rows[0].count;
  const before = await count();
  await db.query("select private.eli_v27_dispatch()");
  assert.equal(await count(), before);
  await db.query("update private.eli_v27_tasks set created_at=now()-interval '25 hours' where id=$1", [task]);
  await command("Aprueba tarea V27 " + task);
  const expired = await record(task);
  assert.equal(expired.status, "failed");
  assert.equal(expired.last_error, "expired");
  assert.equal(await notices(task), 0);
});

test("el aviso y su comprobación son atómicos cuando el destino no está disponible", async () => {
  const task = id();
  await command("Tarea V27 con informe: total de cursos", owner, task);
  const planner = await work("claim");
  assert.equal(planner.id, task);
  await work("plan", planner, ["academia"]);
  const reading = await work("claim");
  assert.equal(reading.id, task);
  await work("evidence", reading, await work("internal", reading));
  assert.equal((await record(task)).status, "queued");
  const job = await work("claim");
  await db.exec(`create function private.reject_notice() returns trigger language plpgsql as $$
    begin
      if new.body like 'Completada · Informe privado ELI V28%' then return null; end if;
      return new;
    end $$;
    create trigger reject_notice before insert on public.whatseli_messages
    for each row execute function private.reject_notice();`);
  try {
    await assert.rejects(work("report", job, "Completada · Informe privado ELI V28 · " + task), /could not be verified/);
    assert.equal((await record(task)).status, "working");
    assert.equal(await notices(task), 0);
  } finally {
    await db.exec("drop trigger reject_notice on public.whatseli_messages");
  }
  await work("retry", job, "temporary");
  await ready(task);
  await tick();
  assert.equal((await record(task)).status, "completed");
  assert.equal(await notices(task), 1);
});
