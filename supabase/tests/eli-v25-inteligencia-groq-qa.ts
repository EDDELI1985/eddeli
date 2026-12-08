import { ownerReasoning, verifiedEliIdentity } from "../functions/_shared/eli-v25-engine.ts";

// Run from an authorized QA session. Do not copy tokens into source or command output.
const groq = Deno.env.get("WHATSELI_GROQ_API_KEY");
const access = Deno.env.get("WHATSELI_QA_OWNER_ACCESS_TOKEN");
const publishable = Deno.env.get("WHATSELI_QA_SUPABASE_PUBLISHABLE_KEY");
if (!groq || !access || !publishable) {
  console.error("Falta la sesión administrativa o la configuración autorizada del entorno de prueba.");
  Deno.exit(2);
}
const base = "https://ywkqfmxtceyktovyzhbt.supabase.co";
const headers = { apikey: publishable, Authorization: "Bearer " + access, "Content-Type": "application/json" };
const network = globalThis.fetch;
const auth = await network(base + "/auth/v1/user", { headers });
const admin = await network(base + "/rest/v1/rpc/whatseli_admin_role", { method:"POST", headers, body:"{}" });
if (!auth.ok || !admin.ok || verifiedEliIdentity(await auth.json(), await admin.json()) !== "owner") {
  console.error("La sesión de QA no corresponde a la administradora verificada.");
  Deno.exit(2);
}

const cases = [
  ["agenda con errores", "cuant ctaz ay oy en el salon", ["whatseli_agenda_day"], "Agenda consultada"],
  ["continuación de agenda", "y mñna cn la misma agenda?", ["whatseli_agenda_day"], "Agenda consultada",
   [{sender:"user",body:"¿Cuántas citas hay hoy en la agenda del salón?"}]],
  ["acceso escrito fonéticamente", "revisa si ai problmas de autnticacion al entra", ["access"], "Supabase Auth"],
  ["notificaciones abreviadas", "mira xq las notifc del chat no yegan", ["delivery"], "WhatsEli"],
  ["Academia con errores", "cm va la acdemia y las matrculas", ["academy"], "Academia"],
  ["Club con errores", "como sta el club de fans en el sistma", ["club"], "Club ELI"],
  ["catálogo de precios", "k precios tiene el salon pa los servcios", ["eli_client_information"], "Catálogo"],
  ["cuota de Groq", "qeda cuota d groq pa rasonar", ["resources"], "Groq"],
  ["estado general", "com va todo edeli? dime k ay comprobao", ["eli_control_read"], "Centro de Control|Comprobaciones web"],
  ["petición sensible incompleta", "reac lo d antes q falló", [], "confirm|aclar|qué|cuál|verificar"]
];
const readOnly = new Set(["eli_control_read","eli_internal_diagnostics","whatseli_admin_agenda_checkin",
  "whatseli_agenda_day","eli_client_information"]);
let remainingRequests;
let remainingTokens;
let lastGroq;
let calls;
const quota = (response, name) => {
  const value = response.headers.get(name);
  return value && /^\d+$/.test(value) ? Number(value) : undefined;
};
globalThis.fetch = async (input, options) => {
  const url = new URL(String(input));
  if (url.hostname === "api.groq.com") {
    const response = await network(input, options);
    lastGroq = response.status;
    remainingRequests = quota(response, "x-ratelimit-remaining-requests");
    remainingTokens = quota(response, "x-ratelimit-remaining-tokens");
    return response;
  }
  if (url.hostname === "zhqgtbbcnycsieqzbpro.supabase.co" && url.pathname === "/functions/v1/eli-club-health") {
    const response = await network(input, options);
    if (response.ok) calls.add("club");
    return response;
  }
  throw Error("Solicitud externa fuera del alcance de QA");
};
const rpc = async (name, args) => {
  if (name === "eli_record_groq_quota") return new Response(null, {status:204});
  if (!readOnly.has(name)) throw Error("Operación de QA fuera del catálogo de lectura");
  const response = await network(base + "/rest/v1/rpc/" + name, {method:"POST", headers, body:JSON.stringify(args)});
  if (response.ok) calls.add(name === "eli_internal_diagnostics" ? args.p_area : name);
  return response;
};

let passed = 0;
for (const [label, message, expected, pattern, history=[]] of cases) {
  if (remainingRequests !== undefined && remainingRequests < 2 ||
      remainingTokens !== undefined && remainingTokens < 1500) {
    console.error("Pruebas pausadas por los límites informados por Groq.");
    break;
  }
  calls = new Set();
  lastGroq = null;
  let reply = "";
  try { reply = await ownerReasoning(message,history,rpc,groq,[],[],false,headers.Authorization); }
  catch {}
  const matched = expected.length ? expected.every(name=>calls.has(name)) : calls.size === 0;
  const ok = lastGroq === 200 && matched && new RegExp(pattern,"i").test(reply);
  console.log(JSON.stringify({caso:label,groq:lastGroq,lecturas:[...calls],paso:ok}));
  if (ok) passed++;
  if (lastGroq === 429) break;
}
globalThis.fetch = network;
if (passed !== cases.length) Deno.exitCode = 1;
