import { clientMemoryReply, representativeMemoryReply, reasoningMemory, privateMemoryReasoning } from "../functions/_shared/eli-v25-engine.ts";

const env = Deno.env;
const base = env.get("API_URL");
const publicKey = env.get("ANON_KEY");
const serviceKey = env.get("SERVICE_ROLE_KEY");
if (!base || !["127.0.0.1", "localhost"].includes(new URL(base).hostname) || !publicKey || !serviceKey) {
  throw Error("Supabase local requerido");
}
async function request(path, body, token = publicKey, apiKey = publicKey) {
  return fetch(base + path, {
    method: "POST",
    headers: { apikey: apiKey, Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
}
function check(condition, label) {
  if (!condition) throw Error(label);
}
const password = crypto.randomUUID();
const profiles = [
  { role: "representative", topic: "Limonario", old: "turquesa", current: "violeta", rpc: "whatseli_representative_memory", command: representativeMemoryReply },
  { role: "client", topic: "Azucenario", old: "naranja", current: "dorado", rpc: "eli_client_memory", command: clientMemoryReply },
];
async function signIn(email) {
  const response = await request("/auth/v1/token?grant_type=password", { email, password });
  check(response.ok, "Inicio de sesión local HTTP " + response.status);
  const data = await response.json();
  const claims = JSON.parse(atob(data.access_token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
  check(claims.session_id && claims.sub === data.user.id, "Sesión autenticada sin identidad verificable");
  return { session: claims.session_id, user: data.user.id, rpc: (name,args) => request("/rest/v1/rpc/" + name,args,data.access_token) };
}

const trials = [];
for (const profile of profiles) {
  const { role, topic, current, old, command } = profile;
  const email = role + "@v25.example.com";
  const created = await request("/auth/v1/admin/users", { email, password, email_confirm: true, app_metadata:{ v25_fixture_role:role } }, serviceKey, serviceKey);
  check(created.ok, "Creación ficticia " + role + " HTTP " + created.status);
  const first = await signIn(email);
  const id = crypto.randomUUID();
  const question = topic + ": ¿qué color corresponde al marcador ficticio? Responde solo el color.";
  check((await command("Recuerda: " + topic + " marcador " + old, id, first.rpc))?.startsWith("Guardé"), role + " guardado");
  let notes = await reasoningMemory(role,first.rpc,question);
  check(notes.length === 1 && notes[0].texto.includes(old),role+" recuperación inicial");
  check((await command("Corrige recuerdo " + id + ": " + topic + " marcador " + current,crypto.randomUUID(),first.rpc))?.startsWith("Corregí"),role+" corrección");
  const second = await signIn(email);
  check(second.session !== first.session && second.user === first.user,role+" sesión distinta");
  notes = await reasoningMemory(role,second.rpc,question);
  check(notes.length === 1 && notes[0].texto.includes(current) && !notes[0].texto.includes(old),role+" corrección persistente");
  trials.push({ ...profile, id, second, question });
  console.log("PASS " + role + " Auth, guardado, corrección y recuperación en sesión nueva");
}
const [rep,client] = trials;
for(const [actor,target] of [[rep,client],[client,rep]]) {
  const ownRead = await actor.second.rpc(actor.rpc,{p_action:"recall",p_text:target.topic});
  check(ownRead.ok && (await ownRead.json()).length===0,actor.role+" lectura de dato ajeno");
  const ownEdit = await actor.second.rpc(actor.rpc,{p_action:"edit",p_id:target.id,p_text:"dato ajeno"});
  check(ownEdit.ok && await ownEdit.json()===false,actor.role+" edición de dato ajeno");
  const foreign = await actor.second.rpc(target.rpc,{p_action:"recall",p_text:target.topic});
  check(actor.role==="client" ? foreign.status===403 : foreign.ok && (await foreign.json()).length===0,actor.role+" permiso del otro perfil");
}
const noAuth=await request("/rest/v1/rpc/eli_client_memory",{p_action:"recall",p_text:"Azucenario"});
check(!noAuth.ok,"memoria de clienta disponible sin sesión");
console.log("PASS aislamiento cruzado, permisos por rol y rechazo anónimo");

const key=env.get("GROQ_V25_TEST_API_KEY");
if (!key) {
  console.log("PENDIENTE GROQ: falta GROQ_V25_TEST_API_KEY");
} else {
  for (const trial of trials) {
    const prompt="Según mi memoria: "+trial.question;
    const result=await privateMemoryReasoning(trial.role,prompt,trial.second.rpc,key);
    check(result?.http===200 && Number.isSafeInteger(result.tokens) && result.tokens>0,trial.role+" telemetría Groq");
    check(result.reply.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z]/g,"")===trial.current,trial.role+" aplicación Groq");
    console.log("PASS Groq "+trial.role+" HTTP 200 y "+result.tokens+" tokens");
  }
}
