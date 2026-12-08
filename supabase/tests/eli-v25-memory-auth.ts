// This test targets only disposable Supabase Auth and Postgres on a standard CI runner.
const env=Deno.env;
const base=env.get("API_URL"), publicKey=env.get("ANON_KEY"), serviceKey=env.get("SERVICE_ROLE_KEY");
const key=env.get("GROQ_V25_TEST_API_KEY");
if(!base||!["127.0.0.1","localhost"].includes(new URL(base).hostname)||!publicKey||!serviceKey)throw Error("Supabase local requerido");
// The fallback checks data wiring only. Actual model inference is verified separately with Groq.
const modelAvailable=!!key;
let modelCalls=0;
if(!modelAvailable){
 const network=fetch;
 globalThis.fetch=async (input,options)=>{
  if(String(input)!=="https://api.groq.com/openai/v1/chat/completions")return network(input,options);
  const payload=JSON.parse(options.body);
  const inputData=JSON.parse(payload.messages.at(-1).content);
  const notes=inputData.recuerdos;
  check(notes?.length===1&&typeof notes[0].texto==="string"&&notes[0].texto.startsWith(inputData.pregunta.split(",")[0]+" marcador "),
   "El chat no envió el recuerdo individual al modelo");
  const marker=notes[0].texto.split(" ").at(-1);
  check(!inputData.pregunta.includes(marker),"La pregunta incluye el valor esperado");
  modelCalls++;
  return Response.json({choices:[{message:{content:marker}}],usage:{total_tokens:1}});
 };
 console.log("INFO proveedor sustituido solo para comprobar el cableado de memoria; sin inferencia Groq en CI");
}
function check(value,label){if(!value)throw Error(label);}
async function request(path,body,token=publicKey,apikey=publicKey){
 return fetch(base+path,{method:"POST",headers:{apikey,Authorization:"Bearer "+token,"Content-Type":"application/json"},
  body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
}
const password=crypto.randomUUID();
const profiles=[
 {role:"owner",email:"owner@v25.example.com",topic:"Aurorario",old:"coral",current:"verde",rpc:"eli_memory_manage"},
 {role:"representative",email:"eliannealmenares9@gmail.com",topic:"Limonario",old:"turquesa",current:"violeta",rpc:"whatseli_representative_memory"},
 {role:"client",email:"client@v25.example.com",topic:"Azucenario",old:"naranja",current:"dorado",rpc:"eli_client_memory"}
];
for(const profile of profiles){
 const created=await request("/auth/v1/admin/users",{email:profile.email,password,email_confirm:true,
  app_metadata:{v25_fixture_role:profile.role}},serviceKey,serviceKey);
 check(created.ok,"Alta local "+profile.role+" HTTP "+created.status);
 profile.user=(await created.json()).id;
}
env.set("SUPABASE_URL",base);
env.set("SUPABASE_ANON_KEY",publicKey);
env.set("SUPABASE_SERVICE_ROLE_KEY",serviceKey);
env.set("WHATSELI_GROQ_API_KEY",key||"qa-local-model");
env.set("WHATSELI_OWNER_EMAIL",profiles[0].email);
env.set("WHATSELI_REPRESENTATIVE_USER_ID",profiles[1].user);

let chatHandler;
const serve=Deno.serve;
try {
 Deno.serve=(handler)=>{chatHandler=handler;};
 await import("../functions/whatseli-chat/index.ts");
}finally{Deno.serve=serve;}
check(typeof chatHandler==="function","No se cargó el chat candidato");
const {reasoningMemory}=await import("../functions/_shared/eli-v25-engine.ts");

async function signIn(profile){
 const result=await request("/auth/v1/token?grant_type=password",{email:profile.email,password});
 check(result.ok,profile.role+" inicio de sesión HTTP "+result.status);
 const session=await result.json();
 const claims=JSON.parse(atob(session.access_token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
 check(claims.session_id&&claims.sub===profile.user,profile.role+" identidad de sesión");
 return {id:claims.session_id,access:session.access_token,refresh:session.refresh_token,
  rpc:(name,args)=>request("/rest/v1/rpc/"+name,args,session.access_token)};
}
async function chat(session,message,requestId=crypto.randomUUID()){
 const response=await chatHandler(new Request(base+"/functions/v1/whatseli-chat",{method:"POST",
  headers:{Authorization:"Bearer "+session.access,"Content-Type":"application/json"},
  body:JSON.stringify({message,request_id:requestId})}));
 check(response.ok,"Chat candidato HTTP "+response.status);
 return (await response.json()).reply;
}
async function clearTestHistory(profile){
 const response=await fetch(base+"/rest/v1/whatseli_messages?user_id=eq."+encodeURIComponent(profile.user),{
  method:"DELETE",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,Prefer:"return=representation"},
  signal:AbortSignal.timeout(6000)});
 check(response.ok,profile.role+" no se pudo abrir conversación sin historial");
 return (await response.json()).length;
}
function exactValue(reply){
 return reply.split("\n\nRecuerdos privados relacionados:\n")[0].replace(/^Dairovis,\s*/,"")
  .normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z]/g,"");
}
const failures=[];
for(const profile of profiles){
 try{
  const {role,topic,old,current}=profile;
  const first=await signIn(profile);
  if(role==="representative"){
   const roleResult=await first.rpc("whatseli_admin_role",{});
   check(roleResult.ok&&await roleResult.json()==="client","Representante obtuvo permisos de agenda con recordatorios desactivados");
   const memoryAccess=await first.rpc(profile.rpc,{p_action:"recall",p_text:topic});
   let memoryCode="";
   if(!memoryAccess.ok){const error=await memoryAccess.json();memoryCode=error.code||"";}
   check(memoryAccess.ok,"Permiso de memoria de representante HTTP "+memoryAccess.status+" "+memoryCode);
  }
  profile.id=crypto.randomUUID();
  const question="Según mi memoria: "+topic+", ¿cuál es el color del marcador ficticio? Responde solo el color.";
  const saved=await chat(first,"Recuerda: "+topic+" marcador "+old,profile.id);
  check(/guard[eé]/i.test(saved),role+" guardado por el chat: "+saved);
  const history=await clearTestHistory(profile);
  check(history===2,role+" no se aisló el historial anterior");
  let notes=await reasoningMemory(role,first.rpc,topic);
  check(notes.length===1&&notes[0].texto.includes(old),role+" recuperación del recuerdo inicial");
  const original=await chat(first,question);
  if(exactValue(original)!==old)failures.push(role+" no aplicó el recuerdo original en una conversación separada");
  check(/correg[ií]|cambio registrado/i.test(await chat(first,
   "Corrige recuerdo "+profile.id+": "+topic+" marcador "+current)),role+" corrección por el chat");
  check(await clearTestHistory(profile)===4,role+" historial de prueba previo inesperado");
  const signedOut=await request("/auth/v1/logout?scope=local",{},first.access);
  check(signedOut.ok,role+" cierre de sesión HTTP "+signedOut.status);
  const oldRefresh=await request("/auth/v1/token?grant_type=refresh_token",{refresh_token:first.refresh});
  check(!oldRefresh.ok,role+" el cierre no revocó la renovación");
  const second=await signIn(profile);
  check(first.id!==second.id,role+" la nueva sesión reutilizó el identificador anterior");
  profile.session=second;
  notes=await reasoningMemory(role,second.rpc,topic);
  check(notes.length===1&&notes[0].texto.includes(current)&&!notes[0].texto.includes(old),role+" corrección persistente");
  const applied=await chat(second,question);
  if(exactValue(applied)!==current)failures.push(role+" no aplicó exclusivamente la corrección en el chat nuevo");
  console.log("PASS "+role+" autenticación, guardado, corrección, cierre de sesión, renovación revocada y recuperación sin historial");
  if(exactValue(original)===old&&exactValue(applied)===current)console.log("PASS "+role+" chat candidato aplicó el recuerdo original y luego solo el corregido");
 }catch(error){failures.push(profile.role+" "+error.message);}
}
for(const actor of profiles){
 if(!actor.session)continue;
 for(const target of profiles){
  if(actor===target||!target.session)continue;
  const otherNotes=await reasoningMemory(actor.role,actor.session.rpc,target.topic);
  check(!otherNotes.length,actor.role+" pudo leer el recuerdo de "+target.role);
  const otherEdit=await actor.session.rpc(actor.rpc,{p_action:"edit",p_id:target.id,p_text:"dato ajeno"});
  check(otherEdit.ok&&await otherEdit.json()===false,actor.role+" pudo editar el recuerdo de "+target.role);
  console.log("PASS aislamiento "+actor.role+" → "+target.role+" lectura y edición");
 }
}
const client=profiles[2];
if(client.session){
 for(const rpc of ["eli_memory_manage","whatseli_representative_memory"]){
  const denied=await client.session.rpc(rpc,{p_action:rpc==="eli_memory_manage"?"match":"recall",p_text:"memoria"});
  check(denied.status===403,"La clienta obtuvo acceso a una función de otro perfil");
 }
}
for(const rpc of profiles.map(profile=>profile.rpc)){
 check(!(await request("/rest/v1/rpc/"+rpc,{p_action:"recall",p_text:"memoria"})).ok,"Memoria anónima "+rpc);
}
console.log("PASS rechazo de accesos anónimos y permisos por perfil");
if(failures.length)throw Error(failures.join(" | "));
if(!modelAvailable)check(modelCalls===6,"El chat no consultó el modelo antes y después en los tres perfiles");
