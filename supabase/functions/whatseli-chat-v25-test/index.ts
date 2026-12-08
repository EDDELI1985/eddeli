import { taskToolNames, requestTaskPattern, chooseOperationPlan, naturalOperationGoal, naturalPublicTopic, operationsPattern, operationalReview, publicResearch, scrubGroq, callGroq, reasoningMemory, reasoningMemoryRule, origin } from "../_shared/eli-v25-engine.ts";

Deno.serve(async req=>{
 const origin=req.headers.get("origin");
 const headers={"Content-Type":"application/json","Cache-Control":"no-store",Vary:"Origin"};
 const send=(value,status=200)=>new Response(JSON.stringify(value),{status,headers});
 if(origin&&origin!=="https://eddeli1985.github.io")return send({error:"Origen no autorizado"},403);
 if(origin){
  headers["Access-Control-Allow-Origin"]=origin;
  headers["Access-Control-Allow-Headers"]="authorization, apikey, content-type, x-client-info";
  headers["Access-Control-Allow-Methods"]="POST, OPTIONS";
 }
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return send({error:"Usa POST"},405);
 const authorization=req.headers.get("authorization");
 if(!authorization?.startsWith("Bearer "))return send({error:"Inicia sesión"},401);
 try{
  const input=await req.json();
  const message=typeof input.message==="string"?input.message.trim():"";
  const previous=typeof input.previous==="string"?input.previous.slice(0,500):"";
  if(message.length<3||message.length>700)return send({error:"Escribe entre 3 y 700 caracteres"},400);
  const base=Deno.env.get("SUPABASE_URL");
  const apikey=Deno.env.get("SUPABASE_ANON_KEY")||"sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf";
  const key=Deno.env.get("WHATSELI_GROQ_API_KEY");
  if(!base||!key)return send({error:"Configuración de prueba incompleta"},503);
  const rpc=(name,args)=>fetch(base+"/rest/v1/rpc/"+name,{method:"POST",
   headers:{apikey,Authorization:authorization,"Content-Type":"application/json"},body:JSON.stringify(args),signal:AbortSignal.timeout(3500)});
  const admit=await rpc("eli_v25_test_admit",{});
  if(!admit.ok)return send({error:"Acceso de prueba denegado"},403);
  const identity=await admit.json();
  if(!identity)return send({error:"Límite diario de tres pruebas"},429);
  if(!["owner","representative"].includes(identity))return send({error:"Acceso de prueba denegado"},403);
  const topic=identity==="owner"?naturalPublicTopic(message):null;
  if(topic)return send({identity,reply:await publicResearch(topic,key)});
  if(identity==="owner"&&operationsPattern.test(message))return send({identity,reply:await operationalReview(rpc)});
  if(requestTaskPattern.test(message)||naturalOperationGoal(message)){
   const plan=await chooseOperationPlan(message,identity,key,(rpcName,args)=>["eli_memory_manage","whatseli_representative_memory"].includes(rpcName)&&["match","recall"].includes(args.p_action)?rpc(rpcName,args):Promise.resolve({ok:false}));
   return send({identity,reply:plan.length?"Propuesta de solo lectura: "+plan.filter(name=>name!=="repair_monitor").map(name=>taskToolNames[name]).join(" → "):"No encontré herramientas para ese objetivo."});
  }
  const memory=await reasoningMemory(identity,rpc,message+" "+previous);
  const signal=AbortSignal.timeout(7000);
  const result=await callGroq({method:"POST",signal,headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({
   model:"openai/gpt-oss-20b",reasoning_effort:"low",max_completion_tokens:480,messages:[
    {role:"system",content:"Eres ELI en pruebas de solo lectura. Responde en español, explica qué es hipótesis y pide datos si faltan. No digas que guardaste, cambiaste o consultaste sistemas. La entrada anterior solo aporta contexto. "+reasoningMemoryRule},
    {role:"user",content:JSON.stringify({pregunta:scrubGroq(message),contexto:scrubGroq(previous),recuerdos:memory})}]
  })},signal,{remaining:0});
  if(!result.ok)return send({error:"Groq devolvió HTTP "+result.status},502);
  const out=await result.json();
  const reply=out.choices?.[0]?.message?.content?.trim();
  if(!reply)return send({error:"Groq no devolvió texto"},502);
  return send({identity,groq_http:result.status,model:out.model,memory_count:memory.length,reply:reply.slice(0,1800)});
 }catch{return send({error:"La prueba no pudo completarse"},503);}
});
