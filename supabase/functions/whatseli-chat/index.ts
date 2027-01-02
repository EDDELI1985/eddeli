import { allocation, reviseAllocation } from "../_shared/eli-allocation.ts";
import { historyTopic, jointReply, researchQuery, research, recover } from "../_shared/eli-depth.ts";
import { depthChat, scrubGroq } from "../_shared/eli-v25-engine.ts";
import { practiceRequest, writingTurn, draftContext, weeklyPlan, goalFollow, readyText, needsStrategy, creativePlan, secretText, wordLimit } from "../_shared/eli-general.ts";
import { ownerAnalysis, ownerIntent, selector } from "../_shared/eli-owner-analysis.ts";
import { continuity, continuityMessage } from "../_shared/eli-continuity.ts";
import { contactCapability, ownerDialogue, isDialogueReply, activeConversation, needsAntecedent, numericRevision } from "../_shared/eli-dialogue.ts";
import { chooseRecovery } from "../_shared/eli-authorized-recovery.ts";
import { handleScheduledRecovery } from "../_shared/eli-scheduled-recovery.ts";
import { brainTool, personalMemoryQuestion, privateMemoryReasoning, clientMemoryReply, answer, clientHelpfulReply, operationTaskReply, naturalPublicTopic, operationsPattern, operationalReview, publicResearch, ownerCorrection, representativeMemoryReply, elianneUserId, representativeReply, verifiedEliIdentity, ownerToolsReply, staffPaymentReply, giftCardTopic, giftCardReply, staffAgendaReply, memoryOutput, temporaryPattern, isMemoryMessage, privateContextSeparator, managePattern, taskPattern, listPattern, investigatePattern, ownerWork, monitorInvestigation, approvedMemoryPreferences, incidentSummary, naturalInvestigation, clubAndAdminReport, diagnosticsCommand, confirmRestore, memoryKeywords, relevantMemory, historicalSummary, ownerReasoning, cors, respond, runAdministrativeTool } from "../_shared/eli-v25-engine.ts";

import { v28Gate, v28Summary, planSummary } from "../_shared/eli-v28-policy.ts";
import { v27Command, v27Rpc, v27TaskReply, v27Tick, v27WorkerAuthorized } from "../_shared/eli-v27-tasks.ts";
import { answerPublic } from "./publico.ts";

// Enable the accepted paths only on the EDDELI deployment. An explicit
// project setting (including "false") always takes precedence.
function eliReleaseEnabled(name: "ELI_BRAIN_ENABLED" | "ELI_RECOVERY_ENABLED" | "ELI_DIALOGUE_ENABLED" | "ELI_CONTINUITY_ENABLED" | "ELI_ANALYSIS_ENABLED" | "ELI_GENERAL_ENABLED" | "ELI_DEPTH_ENABLED", base: string) {
 const flag=Deno.env.get(name);
 return flag===undefined ? base==="https://ywkqfmxtceyktovyzhbt.supabase.co" : flag==="true";
}

Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return respond({error:"Método no permitido"},405);
 const path=new URL(req.url).pathname;
 if(path.endsWith("/publico"))return answerPublic(req);
 const base=Deno.env.get("SUPABASE_URL"), publicKey=Deno.env.get("SUPABASE_ANON_KEY")||"sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf";
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");let key=legacy;
 if(!key){try{key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;}catch{}}
 if(!base||!key)return respond({error:"Configuración pendiente"},503);
 const headers={apikey:key,"Content-Type":"application/json"};if(legacy)headers.Authorization="Bearer "+key;
 const v27Enabled=Deno.env.get("ELI_V27_ENABLED")==="true";
 const taskRpc=v27Rpc(base,headers);
 if(path.endsWith("/v27-worker")){
  const allowed=v27Enabled&&await v27WorkerAuthorized(Deno.env.get("ELI_V27_WORKER_SECRET"),req.headers.get("x-eli-worker-secret"));
  if(!allowed)return Response.json({error:"Acceso denegado"},{status:403});
  try{return Response.json({processed:await v27Tick(taskRpc,Deno.env.get("WHATSELI_GROQ_API_KEY"))});}
  catch{return Response.json({error:"Cola no disponible"},{status:503});}
 }
 if(req.headers.has("X-ELI-Recovery-Proof")){
  if(!eliReleaseEnabled("ELI_RECOVERY_ENABLED",base))return respond({error:"Recuperación no habilitada"},403);
  const secret=Deno.env.get("WHATSELI_GROQ_API_KEY");
  return handleScheduledRecovery(req,async args=>{
   const result=await fetch(base+"/rest/v1/rpc/eli_recovery_exchange",{method:"POST",headers,
    body:JSON.stringify(args),signal:AbortSignal.timeout(6000)});
   if(!result.ok)throw Error("Intercambio de recuperación rechazado");
   return result.json();
  },incident=>secret?chooseRecovery(incident,secret):Promise.resolve(null));
 }
 const token=req.headers.get("authorization")||"";
 if(!token.startsWith("Bearer "))return respond({error:"Inicia sesión"},401);
 try{
 const auth=await fetch(base+"/auth/v1/user",{headers:{apikey:publicKey,Authorization:token}});
 if(!auth.ok)return respond({error:"Sesión no válida"},401);
 const user=await auth.json();if(!user.id)return respond({error:"Sesión no válida"},401);
 const payload=await req.json();const msg=String(payload.message||"").trim(),rid=String(payload.request_id||"");
 if(!msg||msg.length>1000||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(rid))return respond({error:"Mensaje no válido"},400);
 const root=base+"/rest/v1/whatseli_messages";
 const filter="?user_id=eq."+encodeURIComponent(user.id);
 const contact=await fetch(base+"/rest/v1/whatseli_contacts"+filter+"&select=user_id",{headers});
 if(!contact.ok||!(await contact.json()).length)return respond({error:"Completa tu perfil de WhatsEli"},403);
 const existing=await fetch(root+filter+"&request_id=eq."+rid+"&sender=eq.eli&select=body",{headers});
 if(existing.ok){const rows=await existing.json();if(rows.length)return respond({reply:rows[0].body});}
 const history=await fetch(root+filter+"&sender=eq.user&select=body,created_at&order=id.desc&limit=5",{headers});
 if(!history.ok)return respond({error:"No se pudo consultar la conversación"},503);
 const rows=await history.json();
 if(rows.filter(x=>Date.parse(x.created_at)>Date.now()-60000).length>=5)return respond({error:"Espera un minuto antes de enviar más mensajes"},429);
 const lastMessage=rows[0]?.body||"";
 let previous={};for(const row of rows.reverse())if(Date.parse(row.created_at)>Date.now()-1800000){const result=answer(row.body,previous);previous={topic:result.topic,service:result.service};}
 const rpc=(name,args,timeout=6000)=>fetch(base+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:publicKey,Authorization:token,"Content-Type":"application/json"},body:JSON.stringify(args),signal:AbortSignal.timeout(timeout)});
 const role=await rpc("whatseli_admin_role",{}).then(async response=>response.ok?await response.json():null).catch(()=>null);
 if(role===null&&user.id===elianneUserId)return respond({error:"No pude verificar tu acceso de representante. Intenta de nuevo."},503);
 const identity=verifiedEliIdentity(user,role);
 const gate=v28Gate(msg,identity);
 const isV27=!gate&&v27Command.test(msg);
 if(isV27&&!v27Enabled)return respond({error:"Las tareas V27 todavía no están habilitadas"},503);
 if(isV27&&identity!=="owner")return respond({error:"Las tareas V27 requieren acceso de la propietaria"},403);
 let aiReply=gate?(gate.board?await planSummary(rpc):gate.read?await v28Summary(rpc):gate.reply):isV27?await v27TaskReply(msg,rid,(name,args)=>taskRpc(name,{...args,p_actor:user.id})):
 giftCardTopic.test(msg)&&(identity!=="owner"||/\b[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\b/i.test(msg))?await giftCardReply(msg,rpc):null;
 if(!aiReply&&identity==="client")aiReply=await clientMemoryReply(msg,rid,rpc);
 if(!aiReply&&identity==="client")aiReply=await clientHelpfulReply(msg,lastMessage,rpc,Deno.env.get("WHATSELI_GROQ_API_KEY"));
 const analysisOn=identity==="owner"&&eliReleaseEnabled("ELI_BRAIN_ENABLED",base)&&eliReleaseEnabled("ELI_ANALYSIS_ENABLED",base);
 const general=identity==="owner"&&eliReleaseEnabled("ELI_BRAIN_ENABLED",base)&&eliReleaseEnabled("ELI_DIALOGUE_ENABLED",base)&&eliReleaseEnabled("ELI_GENERAL_ENABLED",base);
 const depth=general&&eliReleaseEnabled("ELI_DEPTH_ENABLED",base);
 const continuityOn=identity==="owner"&&eliReleaseEnabled("ELI_CONTINUITY_ENABLED",base)&&eliReleaseEnabled("ELI_BRAIN_ENABLED",base);
 const scoped=continuityOn?{apikey:publicKey,Authorization:token}:headers;
 const brain=identity==="owner"&&eliReleaseEnabled("ELI_BRAIN_ENABLED",base);
 const groqKey=Deno.env.get("WHATSELI_GROQ_API_KEY");
 let recentCache;
 const readOwnerHistory=async()=>{
  if(recentCache)return recentCache;
  const result=await fetch(root+filter+"&select=sender,body,created_at&order=id.desc&limit=8",{headers:scoped,signal:AbortSignal.timeout(2000)});
  return recentCache=result.ok?(await result.json()).reverse():[];
 };
 // Keep drafts and self-contained exercises off the operational path,
 // including when the provider is unavailable or rejects a request.
 let directAudit:string|null=null;
 const practice=depth&&!aiReply?practiceRequest(msg):"";
 if(depth&&!aiReply&&(practice==="clarify"||!secretText(msg))){
  const follow=continuityOn&&reviseAllocation(msg);
  const exact=allocation(msg,follow?await readOwnerHistory().catch(()=>[]):[]);
  if(exact){aiReply=exact;directAudit="razonamiento:verificada"}
  else if(practice==="clarify"){
   aiReply="No consultaré datos reales. ¿Quieres que use cifras inventadas o que trabaje solo con las que me des?";
   directAudit="razonamiento:sin_evidencia";
  }
 }
 const kind=general&&!aiReply?writingTurn(msg):"";
 const draft=kind?draftContext(msg,kind==="edit"?await readOwnerHistory().catch(()=>[]):[]):null;
 const exercise=!aiReply&&!draft&&practice==="explain";
 if(draft||exercise){
  try{
   if(!groqKey)throw Error("Provider unavailable");
   aiReply=await ownerReasoning(msg,draft?.context??[],rpc,groqKey,[],[],false,()=>{},brain,true,continuityOn,general,depth,draft,exercise);
   directAudit=/^(?:No pude|La respuesta quedó|No hice cambios)/i.test(aiReply)?"razonamiento:sin_evidencia":"razonamiento:respondida";
  }catch(e){
   const quota=e?.message==="GROQ_LIMIT";
   aiReply=quota?"Se agotó la cuota temporal. Puedo volver a preparar el texto cuando esté disponible.":"No pude completar el "+(exercise?"ejercicio":"borrador")+". Inténtalo de nuevo en un momento.";
   directAudit=quota?"razonamiento:limitada":"razonamiento:error";
  }
 }
 if(general&&!aiReply&&!secretText(msg)){
  const capability=contactCapability(msg);
  if(capability){aiReply=capability;directAudit="razonamiento:respondida"}
 }
 const topic=depth&&!aiReply&&eliReleaseEnabled("ELI_CONTINUITY_ENABLED",base)?historyTopic(msg):null;
 const naturalGoal=general&&analysisOn&&!aiReply?weeklyPlan(msg):null;
 const joint=depth&&naturalGoal?.balance?naturalGoal:null;
 const external=depth&&!aiReply?researchQuery(msg):null;
 const composed=!!topic||!!joint||external!==null;
 const strategy=general&&analysisOn&&!aiReply&&needsStrategy(msg);
 if(!aiReply&&!composed&&!naturalGoal&&!strategy&&!(general&&creativePlan(msg))&&!(analysisOn&&ownerIntent(msg)))aiReply=await operationTaskReply(msg,identity,rid,rpc,Deno.env.get("WHATSELI_GROQ_API_KEY"));
 if(!aiReply&&identity==="representative")aiReply=await representativeMemoryReply(msg,rid,rpc);
 if(!aiReply&&identity==="representative"&&personalMemoryQuestion.test(msg)){
  aiReply=await privateMemoryReasoning(identity,msg,rpc,Deno.env.get("WHATSELI_GROQ_API_KEY")).then(result=>result?.reply).catch(()=>"No pude consultar tu memoria ahora mismo.");
 }
 const publicTopic=!composed&&identity==="owner"&&!(continuityOn&&continuityMessage(msg))?naturalPublicTopic(msg):null;
 if(!aiReply&&brain&&publicTopic){
  aiReply=await brainTool(identity,msg,publicTopic,await readOwnerHistory().catch(()=>[]),rpc,groqKey);
 }
 if(!aiReply&&publicTopic)aiReply=await publicResearch(publicTopic,brain?null:groqKey);
 if(!aiReply&&identity==="owner"&&operationsPattern.test(msg))aiReply=await operationalReview(rpc);
 const correction=identity==="owner"?msg.match(ownerCorrection):null;
 if(!aiReply&&correction)aiReply=await ownerWork("Corrige la decisión "+correction[1].trim()+": "+correction[2].trim(),rid,rpc).catch(()=>memoryOutput+" No pude verificar el guardado.");
 let audit=directAudit;
 let relevant=[];
 const dialogue=brain&&eliReleaseEnabled("ELI_DIALOGUE_ENABLED",base);
 let answeredLocally=!!directAudit;
 const pick=analysisOn?selector(groqKey):undefined;
 if(!aiReply&&composed){
  const ask=depthChat(groqKey,rpc);
  try{
   if(external!==null)aiReply=await research(external,ask);
   else if(joint&&pick)aiReply=await jointReply(joint.goal,rpc,pick,joint);
   else if(topic){
    const res=await fetch(root+filter+"&sender=eq.user&select=sender,body,created_at&order=id.desc&limit=250",
     {headers:scoped,signal:AbortSignal.timeout(3500)});
    if(!res.ok)throw Error("history");
    aiReply=await recover(msg,topic,await res.json(),ask,scrubGroq);
   }
  }catch{aiReply="No pude comprobar los antecedentes necesarios. Inténtalo más tarde."}
  if(aiReply){answeredLocally=true;audit="razonamiento:"+(aiReply.startsWith("No ")?"sin_evidencia":"parcial");}
 }
 if(!aiReply&&pick){
  const goal=naturalGoal??(general&&goalFollow(msg)?weeklyPlan(msg,await readOwnerHistory().catch(()=>[])):null);
  const query=!goal&&strategy?"Qué aprendiste de mis reservas":msg;
  const turn=goal?.balance&&depth?{answer:await jointReply(goal.goal,rpc,pick,goal),audit:"razonamiento:parcial"}:await ownerAnalysis(identity,query,rpc,pick,goal??undefined);
  if(strategy&&turn?.answer.startsWith("en tu balance")){
   const evidence=turn.answer.replace("en tu balance, de ","De ").replace(/ Comparé tres métodos con \d+ cortes posteriores\. El de menor error fue [^.]+\./,"");
   turn.answer="Antes de gastar dinero, averiguaría si faltan consultas o si cuesta convertirlas en citas. Los horarios por sí solos no confirman una caída de visitas ni su causa. "+evidence+
    "\nDurante tres días de apertura, pregunta en tu estado de WhatsApp qué servicio y franja interesan. Anota consultas y reservas confirmadas por separado. Si te escriben pero pocas personas reservan, revisa los horarios que ofreces. Si casi nadie escribe, cambia el mensaje y compara otros tres días."+
    "\nPuedes usar este texto\n«¿Qué servicio te gustaría hacerte y qué horario te viene mejor? Escríbenos y revisamos la agenda contigo.»";
   turn.audit="razonamiento:parcial";
  }
  if(turn){aiReply=turn.answer;audit=turn.audit;answeredLocally=true;}
 }
 if(continuityOn&&!aiReply){
  const turn=await continuity(identity,msg,rid,rpc,async()=>{
   const r=await fetch(root+filter+"&sender=eq.user&select=sender,body,created_at&order=id.desc&limit=250",
    {headers:scoped,signal:AbortSignal.timeout(3000)});
   if(!r.ok)throw Error("Owner history unavailable");
   return r.json();
  },Date.now(),pick);
  if(turn){aiReply=turn.answer;audit=turn.audit;answeredLocally=true;}
 }
 if(dialogue&&!aiReply){
  const turn=await ownerDialogue(identity,msg,readOwnerHistory,rpc).catch(()=>null);
  if(turn){
   aiReply=turn.answer;
   answeredLocally=true;
   audit="razonamiento:"+(turn.verified?"verificada":turn.partial?"parcial":"sin_evidencia");
  }
 }
 const recallHistory=/^[¿¡]?(?:que (?:decidimos|acordamos|hablamos)|(?:busca|resume) (?:la |las )?conversaciones? anteriores?)\b/.test(msg.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase());
 if(!aiReply&&identity==="owner") {
  try { aiReply=(await runAdministrativeTool({identity,message:msg,token,requestId:rid}))??(await clubAndAdminReport(msg,rpc,token))??(await diagnosticsCommand(msg,rid,rpc))??(/^[¿¡]?(?:investiga|muestra|revisa|consulta) (?:las )?incidencias(?: del monitor)?[?!. ]*$/i.test(msg)?await incidentSummary(rpc):investigatePattern.test(msg)?await monitorInvestigation(rpc):await ownerWork(msg,rid,rpc)); }
  catch { aiReply=memoryOutput+" No pude verificar la operación."; audit="consulta:error"; }
  if(aiReply&&!audit){
   const action=isMemoryMessage({body:msg})||managePattern.test(msg)||taskPattern.test(msg)||listPattern.test(msg)?"memoria":naturalInvestigation(msg)||investigatePattern.test(msg)?"investigacion":"consulta";
   audit=action+":" + (/no pude|no se pudo|no disponible/i.test(aiReply)?"error":"respondida");
  }
 }
 if(!aiReply&&identity==="owner"&&recallHistory){
  try {
   const past=await fetch(root+filter+"&sender=eq.user&select=sender,body&order=id.desc&limit=250",{headers:scoped,signal:AbortSignal.timeout(2500)});
   if(!past.ok)throw Error("History unavailable");
   const terms=memoryKeywords(msg);
   const [notes,summary]=await Promise.all([
    relevantMemory(rpc,msg),
    terms.length?rpc("eli_recall_decisions",{p_terms:terms}):null
   ]);
   if(summary&&!summary.ok)throw Error("Decision index unavailable");
   const decisions=summary?await summary.json():[];
   const history=(await past.json()).filter(row=>!row.body.includes(privateContextSeparator));
   const excerpts=[...new Set([...decisions.map(row=>row.body),...historicalSummary(msg,history)])].slice(0,3);
   audit="memoria:respondida";
   const entries=[...notes.map(row=>"Recuerdo guardado: "+row.note),...excerpts.map(body=>"Mensaje anterior: "+body)];
   aiReply=memoryOutput+(entries.length?"\n"+entries.map(entry=>"• "+entry).join("\n"):" No encontré coincidencias. Indica el proyecto o tema que quieres recuperar.");
  }catch{aiReply=memoryOutput+" No pude verificar el historial en este momento.";audit="memoria:error";}
 }
 if(!aiReply&&identity==="owner"){
   try{
    let recent=[];
    if(msg.toUpperCase()!==confirmRestore){
     recent=await readOwnerHistory();
    }
    if(msg.toUpperCase()!==confirmRestore){
     try {
      const topics=msg.match(/comprobaciones normales|incidencias confirmadas|respuestas? breves?|hora de cuba/gi);
      relevant=await relevantMemory(rpc,topics?.join(" ")||msg);
     }catch{}
    }
    const temporary=msg.match(temporaryPattern)?.[1]?.trim();
    if(!relevant.length&&memoryKeywords(msg).length)relevant=await relevantMemory(rpc,msg).catch(()=>[]);
    let evidenceStatus="respondida";
    if(brain&&!temporary)aiReply=await brainTool(identity,msg,null,recent,rpc,groqKey);
    const context=dialogue?activeConversation(recent):recent;
    if(!aiReply&&dialogue&&!temporary&&(needsAntecedent(msg)||numericRevision(msg)&&/^(?:me equivoqu[eé]|perd[oó]n|eran|en realidad)[, ]+(?:eran |son )?\d+[.!? ]*$/i.test(msg))&&!context.some(row=>row.sender==="user"&&!isMemoryMessage(row))){
     aiReply="¿qué tema quieres retomar? Dime a qué te refieres para no mezclarlo con otra conversación.";
    }
    if(general&&!aiReply&&secretText(temporary||msg))aiReply="Evita incluir claves o contraseñas. Describe el problema sin esos datos y te ayudo.";
    if(!aiReply)aiReply=await ownerReasoning(temporary||msg,context,rpc,groqKey,approvedMemoryPreferences(relevant),relevant,false,outcomes=>{
     const verified=outcomes.filter(entry=>entry.status==="verified").length;
     evidenceStatus=verified===outcomes.length?"verificada":verified||outcomes.some(entry=>entry.status==="partial")?"parcial":"sin_evidencia";
     console.info(JSON.stringify({event:"eli_operational_read",request_id:rid,outcomes}));
    },brain,dialogue,continuityOn,general,depth);
    audit=(msg.toUpperCase()===confirmRestore?"reparacion":"razonamiento")+":"+evidenceStatus;
   }catch(error){
    audit=(msg.toUpperCase()===confirmRestore?"reparacion":"razonamiento")+":"+(error?.message==="GROQ_LIMIT"?"limitada":"error");
    if(general&&!aiReply)aiReply="No pude obtener una respuesta completa ahora. Inténtalo de nuevo en un momento.";
    if(error?.message==="GROQ_LIMIT")aiReply="Groq alcanzó su cuota. Puedes seguir consultando los estados del monitor, incidencias, memoria y tareas desde este chat.";
    if(msg.toUpperCase()===confirmRestore)aiReply="No pude verificar el restablecimiento.";
   }
 }
 if(!aiReply&&identity==="representative"){
  const readHistory=async()=>{
   const result=await fetch(root+filter+"&select=sender,body&order=id.desc&limit=8",{headers,signal:AbortSignal.timeout(2000)});
   return result.ok?(await result.json()).reverse():[];
  };
  aiReply=await representativeReply(msg,lastMessage,rpc,readHistory,groqKey,rid);
 }
 const toolsReply=aiReply?null:await ownerToolsReply(identity,msg,rpc).catch(()=>"No pude consultar el estado administrativo en este momento.");
 const paymentReply=toolsReply?null:staffPaymentReply(role,msg);
 const agendaReply=aiReply||identity==="owner"||toolsReply||paymentReply?null:await staffAgendaReply(role,msg,lastMessage,rpc).catch(()=>null);
 // Preserve explicit copy-ready text. Never strip private or action markers.
 const copyOnly=dialogue&&audit==="razonamiento:respondida"&&typeof aiReply==="string"&&
  (!!draft||(general&&(readyText(msg)||wordLimit(msg)>0))||/^(?:redacta|escribe|crea|genera)\b/i.test(msg)&&/\b(?:solo el texto|solo el mensaje|listo para copiar)[.! ]*$/i.test(msg))&&
  !/^(?:Consulta privada|Memoria administrativa|Ficha privada|Agenda administrativa|Aviso privado)/.test(aiReply);
 let reply=(identity==="owner"&&!copyOnly?"Dairovis, ":"")+(aiReply??toolsReply??paymentReply??agendaReply??answer(msg,previous).reply);
 if(!answeredLocally&&!(dialogue&&(isDialogueReply(reply)||audit?.startsWith("razonamiento:")))&&!gate&&!isV27&&identity==="owner"&&!reply.startsWith("Dairovis, "+memoryOutput)){
  try{
   if(!relevant.length)relevant=await relevantMemory(rpc,msg);
   if(relevant.length){
    const summary=relevant.map(row=>"• "+row.note).join("\n");
    const available=2950-reply.length-privateContextSeparator.length;
    if(available>20)reply+=privateContextSeparator+(summary.length<=available?summary:summary.slice(0,available-1)+"…");
   }
  }catch{}
 }
 const records=[{user_id:user.id,request_id:rid,sender:"user",body:msg},{user_id:user.id,request_id:rid,sender:"eli",body:reply}];
 const saved=await fetch(root+"?on_conflict=user_id,request_id,sender",{method:"POST",headers:{...headers,Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify(records)});
 if(!saved.ok)return respond({error:"No se pudo guardar el mensaje"},503);
 if(identity==="owner"&&audit){
  try{
   const recorded=await fetch(base+"/rest/v1/rpc/eli_v21_audit",{method:"POST",headers,signal:AbortSignal.timeout(1500),body:JSON.stringify({p_actor:user.id,p_request:rid,p_action:audit})});
   if(!recorded.ok)console.warn("ELI audit write failed",recorded.status);
  }catch{console.warn("ELI audit write unavailable");}
 }
 return respond({reply});
 }catch{return respond({error:"Error de conexión. Intenta de nuevo."},503);}
});
