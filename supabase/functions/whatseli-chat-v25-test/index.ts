import { operationTaskReply, proposeEvidenceFollowup, taskToolNames, requestTaskPattern, chooseOperationPlan, naturalOperationGoal, naturalPublicTopic, operationsPattern, operationalReview, publicResearch, scrubGroq, callGroq, reasoningMemory, reasoningMemoryRule, origin } from "../_shared/eli-v25-engine.ts";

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
  if(["adaptacion-preparar","adaptacion-ejecutar"].includes(input.action)){
   const base=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("WHATSELI_GROQ_API_KEY");
   if(!base||!key)return send({error:"Configuración incompleta"},503);
   const request=(name,args,timeout=4500)=>fetch(base+"/rest/v1/rpc/"+name,{method:"POST",
    headers:{apikey:Deno.env.get("SUPABASE_ANON_KEY")||"sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf",
     Authorization:authorization,"Content-Type":"application/json"},body:JSON.stringify(args),signal:AbortSignal.timeout(timeout)});
   const admit=await request("eli_v25_test_admit",{});
   if(!admit.ok||await admit.json()!=="owner")return send({error:"Sesión administrativa requerida o límite alcanzado"},403);
   const isolated={
    eli_operation_task:"eli_v25_iso_operation_task",
    eli_find_operation_tasks:"eli_v25_iso_find_operation_tasks",
    eli_v25_adapt_operation_task:"eli_v25_iso_v25_adapt_operation_task"
   };
   const rpc=(name,args,timeout)=>isolated[name]?request(isolated[name],args,timeout):
    Promise.resolve(new Response(JSON.stringify([]),{status:200}));
   const objective="Verifica primero la agenda de hoy y compara las reservas con las realizadas. Decide la comprobación adicional a partir de esa evidencia, solo si hay una diferencia sin explicar.";
   const prepare=input.action==="adaptacion-preparar";
   const lookup=async()=>{
    const result=await rpc("eli_find_operation_tasks",{p_query:"Verifica primero la agenda de hoy"});
    if(!result.ok)throw Error("Tarea aislada no disponible");
    return await result.json();
   };
   const state=async task=>{
    const result=await rpc("eli_operation_task",{p_action:"status",p_task:task});
    if(!result.ok)throw Error("Estado aislado no disponible");
    return await result.json();
   };
   const existing=await lookup();
   if(prepare&&existing.length>0){
    const job=await state(existing[0].id);
    return send({prepared:!!job.evidence.length,environment:"fixture aislada",plan:job.plan,state:job.state});
   }
   if(!prepare&&existing.length!==1)return send({error:"Falta la tarea aislada"},409);
   const before=prepare?null:await state(existing[0].id);
   let diagnostic=null;
   const observe=event=>{diagnostic=event;console.info(JSON.stringify({event:"v25_operation_adaptation",...event}));};
   const id=crypto.randomUUID();
   const message=prepare?"Inicia una tarea para "+objective:"Continúa tarea "+before.id;
   const reply=await operationTaskReply(message,"owner",id,rpc,key,observe);
   const job=await state(prepare?id:before.id);
   if(!job)return send({error:reply||"El ejecutor no creó una tarea"},409);
   const verified=job.evidence.filter(row=>row.estado==="verificada").map(row=>row.herramienta);
   const added=job.evidence.find(row=>row.adaptacion)?.adaptacion.etapa??null;
   return send({prepared:prepare&&verified.length>0,environment:"fixture aislada",plan:job.plan,state:job.state,
    verified,added,addedExecuted:!!added&&verified.includes(added),diagnostic,
    priorEvidencePreserved:before?JSON.stringify(job.evidence.slice(0,before.evidence.length))===JSON.stringify(before.evidence):null});
  }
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
  const start=message.match(requestTaskPattern), natural=naturalOperationGoal(message);
  const resume=/^(?:contin[uú]a|reanuda) (?:la )?(?:[uú]ltima )?tarea de prueba[.!? ]*$/i.test(message);
  const status=/^estado de (?:la )?(?:[uú]ltima )?tarea de prueba[.!? ]*$/i.test(message);
  if(start||natural||resume||status){
   const allowed=identity==="owner"?["agenda","elianne","incidents","academy","delivery","resources","access"]:["agenda","elianne"];
   const taskRpc=async args=>{
    const response=await rpc("eli_v25_test_task",args);
    if(!response.ok)throw Error("La operación aislada no se pudo verificar");
    return response.json();
   };
   let task;
   if(start||natural){
    const objective=start?.[1]||natural;
    const plan=(await chooseOperationPlan(objective,identity,key,(name,args)=>["eli_memory_manage","whatseli_representative_memory"].includes(name)&&["match","recall"].includes(args.p_action)?rpc(name,args):Promise.resolve({ok:false}))).filter(name=>allowed.includes(name)).slice(0,4);
    if(!plan.length)return send({identity,reply:"No encontré herramientas de solo lectura para ese objetivo."});
    task=await taskRpc({p_action:"start",p_objective:objective,p_plan:plan});
   }else task=await taskRpc({p_action:"status"});
   if(!task)return send({identity,reply:"Tu cuenta aún no tiene tareas de prueba."});
   if(resume){
    const proposal=await proposeEvidenceFollowup(task,allowed,key);
    if(proposal)task=await taskRpc({p_action:"adapt",p_id:task.id,p_step:task.step,p_extra:proposal.tool,p_hypothesis:proposal.hypothesis});
   }
   if(!status&&task.step<=task.plan.length)task=await taskRpc({p_action:"advance",p_id:task.id,p_step:task.step});
   const evidence=task.evidence.map(row=>row.hipotesis?"Hipótesis de Groq: "+row.hipotesis+" · Se añadió "+taskToolNames[row.siguiente]:taskToolNames[row.herramienta]+": "+JSON.stringify(row.resultado).slice(0,410));
   return send({identity,reply:"Tarea de prueba "+task.id+"\nPlan: "+task.plan.map(name=>taskToolNames[name]).join(" → ")+"\n"+evidence.join("\n")+"\n"+(task.step<=task.plan.length?"Escribe «Continúa la tarea de prueba» para evaluar la evidencia y avanzar.":"Etapas previstas completadas. Puedes pedir una revisión de la evidencia con «Continúa la tarea de prueba».")});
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
