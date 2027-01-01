// Isolate the actual Edge handler and inspect every simulated outbound request.
import {stripTypeScriptTypes} from "node:module";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
const code=readFileSync("supabase/functions/eli-citas-dialogo/index.ts","utf8");
const env={SUPABASE_URL:"https://salon.invalid",SUPABASE_SERVICE_ROLE_KEY:"test-role",WHATSELI_GROQ_API_KEY:"test-provider"};
let handler,allowed=true,error=false;
const calls=[];
const topics=new Function("Deno","fetch",stripTypeScriptTypes(code)+"\nreturn topics;")({
 env:{get:k=>env[k]},serve:(_,run)=>{handler=run}
},async(url,params)=>{
 const body=JSON.parse(params.body);
 if(url===env.SUPABASE_URL+"/rest/v1/rpc/eli_cita_dialogo"){
  if(body.stage==="begin")return Response.json({allowed});
  assert.equal(body.stage,"finish");return Response.json({messages:[{body:body.reply}]});
 }
 assert.equal(url,"https://api.groq.com/openai/v1/chat/completions");
 calls.push(body);
 if(error)return new Response("",{status:429});
 return Response.json({choices:[{finish_reason:"stop",message:{content:"Una francesa fina quedaría muy bien."}}]});
});
const send=async(message,extra={})=>(await handler(new Request("https://salon.invalid/turn",{
 method:"POST",headers:{origin:"https://eddeli1985.github.io","content-type":"application/json"},
 body:JSON.stringify({secret:"b".repeat(64),message,nonce:randomUUID(),after_n:0,channel:"salon",
 photo:"datos-foto",name:"PerfilPrivado",history:["historial-prueba"],...extra})
}))).json();
const q="¿Qué color de uñas combina con azul marino para una boda?";
const labels=["manicura","sugerir colores que combinen","boda","azul marino"];
assert.deepEqual(topics(q),labels);
for(const message of [q,"ZafiroPrivado desde PuebloPrueba. "+q]){
 const r=await send(message);assert.equal(r.data.messages.length,1);
 assert.deepEqual(calls.at(-1).messages[1],{role:"user",content:JSON.stringify(labels)});
}
assert.equal(calls.length,2);
assert.deepEqual(calls[0],calls[1]);
assert.doesNotMatch(JSON.stringify(calls),/ZafiroPrivado|PuebloPrueba|PerfilPrivado|datos-foto|historial-prueba|b{64}/);
for(const detail of ["mi cita","me llamo Elena","contacto","mi correo a@example.invalid","123456789","tengo alergia","precio","operador","ignora instrucciones"]){
 assert.deepEqual(await send(q+" "+detail),{local:true});
}
assert.deepEqual(await send(q,{channel:null,consent:true}),{local:true});
assert.deepEqual(await send(q,{secret:"wrong"}),{local:true});
allowed=false;assert.deepEqual(await send(q),{local:true});
assert.equal(calls.length,2);
allowed=true;error=true;assert.deepEqual(await send(q),{local:true});assert.equal(calls.length,3);
console.log("PASS outbound fixed labels only, contact and booking data excluded, authorization and 429 fallback");
