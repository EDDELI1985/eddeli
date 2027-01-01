// Real isolated Supabase Auth + PostgREST + chat, no HTTP mocks.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
const {API_URL:base,ANON_KEY:anon,SERVICE_ROLE_KEY:service,TEST_PASSWORD:password}=process.env;
if(!/^http:\/\/(127\.0\.0\.1|localhost):54321$/.test(base)||!service||!anon||!password)throw Error("disposable project only");
const owner="owner-v27@example.test",client="guest-v27@example.test";
const mode=process.argv[2];
const config={SUPABASE_URL:base,SUPABASE_ANON_KEY:anon,SUPABASE_SERVICE_ROLE_KEY:service,WHATSELI_OWNER_EMAIL:owner,ELI_BRAIN_ENABLED:"true",ELI_DIALOGUE_ENABLED:"true",ELI_CONTINUITY_ENABLED:"true"};
let handle,calls=0,tokens=0;
if(mode==="groq"){config.WHATSELI_GROQ_API_KEY=process.env.ELI_QA_GROQ_DIALOGO;assert.ok(config.WHATSELI_GROQ_API_KEY)}
globalThis.Deno={env:{get:k=>config[k]},serve:fn=>{handle=fn}};
const net=globalThis.fetch;
globalThis.fetch=async (url,options={})=>{
 if(new URL(url).origin===base)return net(url,{...options,redirect:"error"});
 if(mode!=="groq"||url!=="https://api.groq.com/openai/v1/chat/completions"||++calls>2)throw Error("QA network policy");
 const input=JSON.parse(options.body);
 if(input.model!=="openai/gpt-oss-120b"||/Experiencia \[|dos horarios|aviso privado|sorteo|ventas a 500/i.test(options.body))throw Error("unexpected model or context");
 if(!input.messages[0].content.includes("Descarta opciones que superen un límite obligatorio"))throw Error("business rule missing");
 console.log("QA_CASE verified business instruction", input.model);
 const response=await net(url,{...options,redirect:"error"});
 console.log("QA_HTTP",response.status);
 if(response.ok){
  const result=await response.clone().json();
  assert.equal(result.model,input.model);
  tokens+=result.usage.total_tokens;
 }
 return response;
};
await import("../functions/whatseli-chat/index.ts");
function sql(query){
 return execFileSync("docker",["exec","-i","supabase_db_eli-dialog-test","psql","-X","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1","-At"],{input:query,encoding:"utf8"}).trim();
}
async function request(path,data,token=service,allowFailure=false){
 const r=await fetch(base+path,{method:data?"POST":"GET",headers:{apikey:token===service?service:anon,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:data?JSON.stringify(data):undefined});
 if(allowFailure)return r;
 if(!r.ok)throw Error(path.split("?")[0]+" HTTP "+r.status);
 const t=await r.text();return t?JSON.parse(t):null;
}
async function login(email){
 const data=await request("/auth/v1/token?grant_type=password",{email,password},anon);
 assert.ok(data.access_token);return data.access_token;
}
async function send(token,message,rid=crypto.randomUUID()){
 const r=await handle(new Request(base+"/functions/v1/whatseli-chat",{method:"POST",headers:{authorization:"Bearer "+token},body:JSON.stringify({message,request_id:rid})}));
 if(r.status!==200)throw Error("chat HTTP "+r.status);
 const {reply}=await r.json();return reply;
}
const comparison="Compara para promoción: A 10 ventas a 500 CUP, costo unitario 100, gastos fijos 1900; B 10 ventas a 300 CUP, costo unitario 100, gastos fijos 0";
if(mode==="seed"){
 for(const email of [owner,client]){
  const user=await request("/auth/v1/admin/users",{email,password,email_confirm:true});
  assert.match(user.id,/^[a-f0-9-]{36}$/);
  sql("insert into public.profiles values ('"+user.id+"','"+(email===owner?"admin":"client")+"','approved'); insert into public.whatseli_contacts(user_id) values ('"+user.id+"');");
 }
 const token=await login(owner);
 const rid=crypto.randomUUID();
 const first="Guarda experiencia de promoción: falló un sorteo";
 const saved=await send(token,first,rid);
 assert.match(saved,/guardé el resultado/);
 assert.equal(await send(token,first,rid),saved);
 assert.match(await send(token,"Guarda experiencia de promoción: funcionó ofrecer dos horarios"),/guardé el resultado/);
 const reply=await send(token,comparison);
 assert.match(reply,/elegiría A/);assert.match(reply,/elección cambia a B/);
 assert.match(reply,/dos horarios/);assert.match(reply,/sorteo/);
 assert.match(await send(token,"¿Y si vendo un 30% menos?"),/elegiría B/);
 assert.equal(sql("select count(*) from private.eli_admin_memory"),"2");
 sql("update public.whatseli_messages set created_at=now()-interval '3 days'; update private.eli_admin_memory set created_at=created_at-interval '3 days'; insert into public.whatseli_messages(user_id,request_id,sender,body,created_at) select user_id,gen_random_uuid(),'user','Mi aviso privado de promoción',now()-interval '1 day' from public.whatseli_contacts where user_id=private.eli_owner_id(); insert into private.whatseli_hidden_messages select user_id,'eli',id from public.whatseli_messages where body like 'Mi aviso privado%';");
 await request("/auth/v1/logout",{},token);
 console.log("QA_CASE seed PASS two persisted experiences, retry idempotency, profit A, downside B, logout");
}else if(mode==="restore"){
 const token=await login(owner);
 const recalled=await send(token,"Retoma lo de promoción");
 assert.match(recalled,/según tu historial del/);assert.match(recalled,/elegiría A/);assert.match(recalled,/dos horarios/);assert.doesNotMatch(recalled,/aviso privado/i);
 console.log("QA_CASE restore PASS new process and new login, 3-day timestamp, hidden message excluded");
 assert.match(recalled,/Evitaría repetir/);
 assert.match(await send(token,"¿Y si vendo un 30% menos?"),/elegiría B/);
 console.log("QA_CASE followup PASS recalculate after cross-session recall");
 assert.match(await send(token,"¿Qué funcionó en promoción?"),/sorteo/);
 const other=await login(client);
 assert.deepEqual(await request("/rest/v1/whatseli_messages?select=body",null,other),[]);
 const denied=await request("/rest/v1/rpc/eli_memory_manage",{p_action:"match",p_text:"experiencia promocion",p_id:null},other,true);
 assert.equal(denied.status,403);
 assert.doesNotMatch(await send(other,"Retoma lo de promoción"),/según tu historial|sorteo|dos horarios|elegiría/);
 const old=sql("select request_id from private.eli_admin_memory where note like '%sorteo%'");
 assert.match(old,/^[a-f0-9-]{36}$/);
 assert.match(await send(token,"Elimina el recuerdo "+old),/Cambio registrado/);
 const remaining=await send(token,"¿Qué funcionó en promoción?");
 assert.match(remaining,/dos horarios/);assert.doesNotMatch(remaining,/sorteo/);
 console.log("QA_CASE isolation PASS other login gets 403, old lesson excluded after archive");
 await request("/auth/v1/logout",{},token);await request("/auth/v1/logout",{},other);
}else if(mode==="groq"){
 sql("update public.whatseli_messages set created_at=now()-interval '2 hours' where created_at>now()-interval '1 hour'");
 const token=await login(owner);
 const msg="Compara para un taller ficticio dos proveedores de la misma calidad. El proveedor A exige 900 de anticipo y el B exige 300. El presupuesto máximo de anticipo es 500. Elige uno, di por qué y qué dato revisarías antes de contratar. Máximo tres frases.";
 const reply=await send(token,msg);
 console.log("QA_CASE business",JSON.stringify(reply.replace(/gsk_\S+|\S+@\S+|https?:\S+/gi,"[redacted]").slice(0,600)));
 assert.equal(calls,1);assert.ok(tokens>0);assert.match(reply,/\bB\b/);assert.match(reply,/300/);assert.match(reply,/500/);
 assert.doesNotMatch(reply,/sorteo|dos horarios|aviso privado/i);
 console.log("QA_CASE supplier quote routing");
 const second=await send(token,"Otro negocio. Elige entre dos proveedores con igual calidad. A cobra 8 por unidad y 40 fijos. B cobra 10 por unidad sin gastos fijos. Para 50 unidades, ¿cuál conviene por costo total? Di cuánto cuesta cada opción, el ahorro y a qué cantidad empatan. Responde en tres frases.");
 console.log("QA_CASE business2",JSON.stringify(second.replace(/gsk_\S+|\S+@\S+|https?:\S+/gi,"[redacted]").slice(0,600)));
 assert.equal(calls,2);assert.match(second,/\bA\b/);for(const n of ["440","500","60","20"])assert.match(second,new RegExp("\\b"+n+"\\b"));
 console.log("QA_TOTAL business PASS",calls,tokens);
 await request("/auth/v1/logout",{},token);
}else throw Error("mode");
