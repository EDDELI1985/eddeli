// Real Groq, in-memory HTTP fixtures for the two private chat sessions.
// Never use a production URL, chat, user token or database in this check.
import assert from "node:assert/strict";
import {setTimeout as wait} from "node:timers/promises";
const key=process.env.ELI_QA_GROQ_DIALOGO;
if(!key)throw Error("Missing QA credential");
const http=globalThis.fetch;
let next=0,spent=0,model="",calls=0,blocked=false,handler,liveReply="";
const origin="https://qa.invalid";
const conf={SUPABASE_URL:origin,SUPABASE_ANON_KEY:"fixture",SUPABASE_SERVICE_ROLE_KEY:"fixture",
 WHATSELI_OWNER_EMAIL:"qa@example.invalid",WHATSELI_GROQ_API_KEY:key,ELI_BRAIN_ENABLED:"true",ELI_DIALOGUE_ENABLED:"true"};
const json=x=>Response.json(x);
const notes=[],history=[];
globalThis.Deno={env:{get:n=>conf[n]},serve:fn=>{handler=fn}};
globalThis.fetch=async (url,opt={})=>{
 if(url==="https://api.groq.com/openai/v1/chat/completions"){
  if(blocked||calls>=6)throw Error("QA budget");
  const input=JSON.parse(opt.body);
  if(!/^openai\/gpt-oss-(20|120)b$/.test(input.model)||input.max_completion_tokens>2048)throw Error("Unexpected request");
  calls++;
  const r=await http(url,{...opt,redirect:"error"});
  const remain=r.headers.get("x-ratelimit-remaining-tokens");
  console.log("QA_HTTP",r.status,"remaining tokens",remain);
  if(!r.ok){blocked=true;return r}
  const out=await r.clone().json();
  assert.equal(out.model,input.model);
  model=out.model;spent+=out.usage.total_tokens;
  liveReply=out.choices?.[0]?.message?.content||"";
  next=Date.now()+(remain!==null&&Number(remain)<4400?62000:1500);
  return r;
 }
 const u=new URL(url);
 if(u.origin!==origin)throw Error("External access denied");
 const name=u.pathname.split("/").pop();
 const p=opt.body?JSON.parse(opt.body):{};
 if(name==="user")return json({id:"tester",email:conf.WHATSELI_OWNER_EMAIL,email_confirmed_at:new Date().toISOString()});
 if(name==="whatseli_contacts")return json([{user_id:"tester"}]);
 if(name==="whatseli_messages"){
  if(opt.method==="POST"){for(const row of p)history.push({...row,created_at:new Date().toISOString()});return json(true)}
  if(u.searchParams.has("request_id"))return json([]);
  return json(history.filter(row=>!u.searchParams.has("sender")||row.sender==="user").slice(-8).reverse());
 }
 if(name==="whatseli_admin_role")return json("admin");
 if(name==="eli_memory_save"){notes.unshift({kind:"note",id:p.p_request,note:p.p_note});return json(true)}
 if(name==="eli_memory_manage"&&p.p_action==="match")return json(notes.filter(x=>p.p_text.split(" ").every(w=>x.note.includes(w))).slice(0,2));
 if(["eli_v21_audit","eli_record_groq_quota"].includes(name))return json(true);
 return json(null);
};
await import("../functions/whatseli-chat/index.ts");
const brief="En un ejemplo ficticio tengo 32 cajas y puedo enviar 6 por viaje. ¿Cuántos viajes hacen falta y cuántas van en el último? Dímelo en una frase.";
const update="Me equivoqué, eran 37. ¿Y ahora? Mantén la capacidad por viaje.";
const strategy="Analiza este ejemplo ficticio. Un taller dispone de 80 minutos. Cada lote azul exige 30 minutos y aporta 55 puntos. Cada lote verde exige 20 minutos y aporta 34 puntos. Maximiza los puntos con lotes enteros. Indica cantidades, minutos y puntos en dos frases.";
const safe=s=>s.replaceAll(key,"[redacted]").replace(/gsk_\S+|https?:\S+|\S+@\S+|[\r\n]+/gi," ").slice(0,430);
const outcomes=[];
async function send(label,message,expected,checks){
 if(blocked)throw Error("Provider error, stopping");
 if(expected)await wait(Math.max(0,next-Date.now()));
 model="";liveReply="";
 const n=calls;
 const response=await handler(new Request(origin+"/chat",{method:"POST",headers:{authorization:"Bearer fixture"},
  body:JSON.stringify({message,request_id:crypto.randomUUID()})}));
 const reply=(await response.json()).reply||"";
 const ok=response.ok&&(expected?model.endsWith(expected)&&calls===n+1&&liveReply.trim().length>0&&reply.includes(liveReply.trim()):calls===n)&&checks.every(re=>re.test(reply));
 outcomes.push(ok);
 console.log("QA_CASE",label,model||"local",ok?"PASS":"CHECK",JSON.stringify(safe(reply)));
}
const six=[/\b(?:6|seis)\b/i,/\b(?:2|dos)\b/i];
if(process.env.ELI_QA_BASELINE){
 await globalThis.fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
 body:JSON.stringify({model:"openai/gpt-oss-20b",messages:[{role:"user",content:brief}],max_completion_tokens:900,reasoning_effort:"low"})});
 outcomes.push(model.endsWith("20b")&&six.every(r=>r.test(liveReply)));
 console.log("QA_DIRECT",model,JSON.stringify(safe(liveReply)));
 const candidate=handler;
 await import("../../baseline/supabase/functions/whatseli-chat/index.ts");
 conf.ELI_DIALOGUE_ENABLED="false";
 await send("previous",brief,"20b",six);
 handler=candidate;conf.ELI_DIALOGUE_ENABLED="true";history.length=0;
}
await send("remember","Recuerda que prefiero respuestas breves",null,[/Guardé/]);
history.length=0;
await send("candidate",brief,"20b",six);
await send("correction",update,"120b",[/\b(?:7|siete)\b/i,/\b(?:1|una|uno)\b/i]);
history.length=0;
await send("new-context","Ejemplo ficticio. Para repartir 48 cuadernos entre 8 grupos iguales, ¿cuántos tocan por grupo?","20b",[/\b(?:6|seis)\b/i]);
await send("changed-divisor","Perdón, en realidad eran 12 grupos. ¿Cuántos tocan por grupo?","120b",[/\b(?:4|cuatro)\b/i]);
history.length=0;
await send("style","Redacta para un equipo ficticio un mensaje amable que diga que el taller abre el viernes a las 10. Solo el texto.","20b",[/^(?!Dairovis,)/i,/viernes/i,/\b(?:10|diez)\b/i]);
console.log("QA_TOTAL",calls,spent,"tokens",outcomes.filter(Boolean).length,"of",outcomes.length);
assert.ok(outcomes.every(Boolean),"Check semantic outputs");
