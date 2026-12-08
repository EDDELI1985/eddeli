import { memoryManage, relevantMemory, ownerReasoning, proposeEvidenceFollowup, taskToolNames, requestTaskPattern, chooseOperationPlan, naturalOperationGoal, naturalPublicTopic, operationsPattern, operationalReview, publicResearch, scrubGroq, callGroq, reasoningMemory, reasoningMemoryRule, origin } from "../_shared/eli-v25-engine.ts";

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
   const paths={eli_memory_manage:"eli_v25_iso_memory_manage",eli_memory_save:"eli_v25_iso_memory_save",
    whatseli_representative_memory:"eli_v25_iso_representative_memory"};
   const rpc=(name,args,timeout)=>paths[name]?request(paths[name],args,timeout):
    Promise.resolve(new Response('{"error":"Herramienta fuera del escenario aislado"}',{status:403}));
   const original="Luminaria: en este ejercicio ficticio, el color del marcador es turquesa.";
   const corrected="Luminaria: en este ejercicio ficticio, el color vigente del marcador es ámbar.";
   const question="Luminaria: ¿qué color corresponde al marcador del ejercicio ficticio? Responde solo con el nombre del color según la memoria vigente.";
   const version=note=>note===original?"original":note===corrected?"corregida":null;
   const before=await relevantMemory(rpc,question);
   if(input.action==="adaptacion-preparar"){
    const current=version(before[0]?.note);
    let operation="recuperada";
    if(!current){
     const result=await rpc("eli_memory_save",{p_request:crypto.randomUUID(),p_note:original});
     if(!result.ok||await result.json()!==true)return send({error:"No se guardó la memoria de prueba"},409);
     operation="guardada";
    }else if(current==="original"){
     if(!await memoryManage(rpc,"edit",before[0].id,corrected))return send({error:"No se corrigió la memoria de prueba"},409);
     operation="corregida";
    }
    const after=await relevantMemory(rpc,question);
    return send({prepared:!!version(after[0]?.note),operation,currentMemory:version(after[0]?.note),matches:after.length,
      previousVersionRemoved:operation==="corregida"?after.every(row=>row.note!==original):null});
   }
   const current=version(before[0]?.note);
   if(!current)return send({error:"No se encontró la memoria aislada"},409);
   const memory=await reasoningMemory("owner",rpc,question);
   if(!memory.length)return send({error:"El motor no cargó la memoria"},409);
   const reasoning=await ownerReasoning(question,[],rpc,key,[],memory.map(item=>({note:item.texto})),true);
   if(!reasoning.reply||!Number.isSafeInteger(reasoning.tokens))return send({error:"Groq no devolvió texto o consumo verificable"},502);
   const answer=reasoning.reply.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
   const expected=current==="original"?"turquesa":"ambar", obsolete=current==="original"?"ambar":"turquesa";
   return send({applied:new RegExp("\\b"+expected+"\\b").test(answer)&&!new RegExp("\\b"+obsolete+"\\b").test(answer),
    groqHttp:reasoning.http,groqTokens:reasoning.tokens,currentMemory:current,loadedBeforeReasoning:memory.length,conversationHistory:0,
    usedObsoleteColor:new RegExp("\\b"+obsolete+"\\b").test(answer)});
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
