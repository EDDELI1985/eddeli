import { ecosystemReportReply, personalMemoryQuestion, privateMemoryReasoning, clientMemoryReply, answer, clientHelpfulReply, operationTaskReply, naturalPublicTopic, operationsPattern, operationalReview, publicResearch, ownerCorrection, representativeMemoryReply, elianneUserId, representativeReply, verifiedEliIdentity, ownerToolsReply, staffPaymentReply, giftCardTopic, giftCardReply, staffAgendaReply, memoryOutput, temporaryPattern, isMemoryMessage, privateContextSeparator, managePattern, taskPattern, listPattern, investigatePattern, ownerWork, monitorInvestigation, approvedMemoryPreferences, incidentSummary, naturalInvestigation, clubAndAdminReport, diagnosticsCommand, confirmRestore, memoryKeywords, relevantMemory, historicalSummary, ownerReasoning, cors, respond, runAdministrativeTool } from "../_shared/eli-v25-engine.ts";

import { chooseRecovery } from "../_shared/eli-authorized-recovery.ts";
import { handleScheduledRecovery } from "../_shared/eli-scheduled-recovery.ts";

Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return respond({error:"Método no permitido"},405);
 const base=Deno.env.get("SUPABASE_URL"), publicKey=Deno.env.get("SUPABASE_ANON_KEY")||"sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf";
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");let key=legacy;
 if(!key){try{key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;}catch{}}
 if(!base||!key)return respond({error:"Configuración pendiente"},503);
 if(req.headers.has("X-ELI-Recovery-Proof")){
  const headers={apikey:key,"Content-Type":"application/json"};if(legacy)headers.Authorization="Bearer "+key;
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
 const headers={apikey:key,"Content-Type":"application/json"};if(legacy)headers.Authorization="Bearer "+key;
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
 const representativeMemoryIdentity=identity==="representative"||
   (identity==="client"&&user.id===elianneUserId&&typeof user.email_confirmed_at==="string");
 let audit=null;
 let aiReply=giftCardTopic.test(msg)?await giftCardReply(msg,rpc):null;
 if(!aiReply&&representativeMemoryIdentity)aiReply=await representativeMemoryReply(msg,rid,rpc);
 const privateMemoryIdentity=identity==="owner"?"owner":representativeMemoryIdentity?"representative":null;
 if(!aiReply&&privateMemoryIdentity&&personalMemoryQuestion.test(msg)){
  try{
   const result=await privateMemoryReasoning(privateMemoryIdentity,msg,rpc,Deno.env.get("WHATSELI_GROQ_API_KEY"));
   aiReply=result?.reply||"No pude consultar tu memoria ahora mismo.";
   if(identity==="owner")audit=result?.reply?"memoria:respondida":"memoria:error";
  }catch{
   aiReply="No pude consultar tu memoria ahora mismo.";
   if(identity==="owner")audit="memoria:error";
  }
 }
 if(!aiReply&&identity==="client")aiReply=await clientMemoryReply(msg,rid,rpc);
 if(!aiReply&&identity==="client")aiReply=await clientHelpfulReply(msg,lastMessage,rpc,Deno.env.get("WHATSELI_GROQ_API_KEY"));
 if(!aiReply&&identity==="owner")aiReply=await ecosystemReportReply(msg,rpc,token);
 if(!aiReply)aiReply=await operationTaskReply(msg,identity,rid,rpc,Deno.env.get("WHATSELI_GROQ_API_KEY"));
 const publicTopic=identity==="owner"?naturalPublicTopic(msg):null;
 if(!aiReply&&publicTopic)aiReply=await publicResearch(publicTopic,Deno.env.get("WHATSELI_GROQ_API_KEY"));
 if(!aiReply&&identity==="owner"&&operationsPattern.test(msg))aiReply=await operationalReview(rpc);
 const correction=identity==="owner"?msg.match(ownerCorrection):null;
 if(!aiReply&&correction)aiReply=await ownerWork("Corrige la decisión "+correction[1].trim()+": "+correction[2].trim(),rid,rpc).catch(()=>memoryOutput+" No pude verificar el guardado.");
 let relevant=[];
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
   const past=await fetch(root+filter+"&sender=eq.user&select=sender,body&order=id.desc&limit=250",{headers,signal:AbortSignal.timeout(2500)});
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
 const groqKey=Deno.env.get("WHATSELI_GROQ_API_KEY");
 if(!aiReply&&identity==="owner"&&(groqKey||msg.toUpperCase()===confirmRestore)){
   try{
    let recent=[];
    if(msg.toUpperCase()!==confirmRestore){
     const result=await fetch(root+filter+"&select=sender,body&order=id.desc&limit=8",{headers,signal:AbortSignal.timeout(2000)});
     if(result.ok)recent=(await result.json()).reverse();
    }
    if(msg.toUpperCase()!==confirmRestore){
     try {
      const topics=msg.match(/comprobaciones normales|incidencias confirmadas|respuestas? breves?|hora de cuba/gi);
      relevant=await relevantMemory(rpc,topics?.join(" ")||msg);
     }catch{}
    }
    const temporary=msg.match(temporaryPattern)?.[1]?.trim();
    if(!relevant.length&&memoryKeywords(msg).length)relevant=await relevantMemory(rpc,msg).catch(()=>[]);
    aiReply=await ownerReasoning(temporary||msg,recent,rpc,groqKey,approvedMemoryPreferences(relevant),relevant,false,token);
    audit=(msg.toUpperCase()===confirmRestore?"reparacion":"razonamiento")+":respondida";
   }catch(error){
    audit=(msg.toUpperCase()===confirmRestore?"reparacion":"razonamiento")+":"+(error?.message==="GROQ_LIMIT"?"limitada":"error");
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
 const agendaReply=toolsReply||paymentReply?null:await staffAgendaReply(role,msg,lastMessage,rpc).catch(()=>null);
 let reply=(identity==="owner"?"Dairovis, ":"")+(aiReply??toolsReply??paymentReply??agendaReply??answer(msg,previous).reply);
 if(identity==="owner"&&!personalMemoryQuestion.test(msg)&&!reply.startsWith("Dairovis, "+memoryOutput)){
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
