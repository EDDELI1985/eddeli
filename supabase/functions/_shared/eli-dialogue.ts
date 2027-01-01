// Read-only owner dialogue. Never dispatch actions from conversation history.
import { executeOperationalTool } from "./eli-operational-tools.ts";

type Rpc = Parameters<typeof executeOperationalTool>[1];
type Row = {sender:string;body:string;created_at?:string};
type Style = "breve" | "natural" | "detallado";
type Topic = "estado" | "agenda" | "pendientes";
type Intent = {topic:Topic; offset:number; style?:Style; advice?:boolean};
const clean=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
 .trim().replace(/^[¿¡ ]*(?:eli[, ]+)?[¿¡ ]*/,"").replace(/[.!? ]+$/,"").replace(/\s+/g," ");
const dates=["ayer","hoy","manana","pasado manana"];
const status=/^(?:(?:dime |cuentame |revisa )?(?:como (?:esta|va|anda|funciona)|que tal (?:esta|va)) (?:la plataforma|edd?eli)|(?:revisa|estado de|revisa el estado de) edd?eli|(?:hay|tenemos) (?:algun problema|problemas|fallos|incidencias) en edd?eli)(?: hoy| ahora)?$/;
const calendar=/^(?:(?:la |mi )?agenda|(?:como (?:esta|va|tenemos)|revisa|muestrame|dime) (?:la |mi )?agenda|(?:cuantas |que )(?:citas|sitas|reservas)(?: pendientes)? (?:hay|tenemos|tengo)|(?:mis |las )?(?:citas|sitas|reservas)(?: pendientes)?)(?: (?:de |para )?(ayer|hoy|manana|pasado manana))?$/;
function direct(s:string):Intent|null {
 if(status.test(s))return {topic:"estado",offset:0};
 const match=s.match(calendar);
 if(!match)return null;
 return {topic:s.includes("pendientes")?"pendientes":"agenda",offset:dates.indexOf(match[1]||"hoy")-1};
}
const dayFollow=/^(?:y )?(?:para |el )?(ayer|hoy|manana|pasado manana)$/;
const follow=/^(?:y )?(?:las pendientes|ahora|que (?:hago|hacemos|me recomiendas|sigue|debo hacer)(?: ahora| primero)?|por que|explicamelo|dame mas detalles|en detalle|mas corto|mas breve|resumelo|vuelve a revisar|continua donde quedamos)$/;
export function isDialogueReply(body:string){
 return /^(?:Dairovis, )?(?:al revisar EDDELI|para el \d{2}\/\d{2}\/\d{4} en Cuba|no pude comprobar (?:la agenda|el estado de EDDELI))/i.test(body.normalize("NFD").replace(/[\u0300-\u036f]/g,""));
}
export function resolveIntent(message:string,history:Row[],now=Date.now()):Intent|null {
 const s=clean(message), initial=direct(s);
 if(initial)return initial;
 if(!dayFollow.test(s)&&!follow.test(s))return null;
 // Only a contiguous chain of owner exchanges. Never reuse
 // numbers, names, instructions or prior tool arguments from the reply.
 const turns=[s];
 let last=now;
 for(let i=history.length-1;i>=1&&turns.length<=4;i-=2){
  const answer=history[i], question=history[i-1];
  if(answer?.sender!=="eli"||question?.sender!=="user"||!isDialogueReply(answer.body))return null;
  const a=Date.parse(answer.created_at||""), q=Date.parse(question.created_at||"");
  if(!(last>=a&&a>=q&&now-q<1800000)||cuba(q)!==cuba(now))return null;
  last=q;
  const text=clean(question.body), intent=direct(text);
  if(!intent){
   if(!dayFollow.test(text)&&!follow.test(text))return null;
   turns.unshift(text);
   continue;
  }
  for(const turn of turns){
   const day=turn.match(dayFollow)?.[1];
   if(day||turn.endsWith("las pendientes")){
    if(intent.topic==="estado")return null;
    if(day)intent.offset=dates.indexOf(day)-1;
    else intent.topic="pendientes";
   }
  }
  intent.style=/corto|breve|resumelo/.test(s)?"breve":/detalle|explicamelo|por que/.test(s)?"detallado":undefined;
  intent.advice=/ahora|hago|hacemos|recomiendas|sigue|debo hacer|por que/.test(s);
  return intent;
 }
 return null;
}


// Resolve vague follow-ups only within the active conversation. Earlier notes
// remain retrievable by the existing explicit memory/decision commands.
export function activeConversation(history:Row[],now=Date.now()){
 const ordered:Row[]=[];
 let last=now;
 for(const row of history.slice(-8).reverse()){
  const when=Date.parse(row.created_at||"");
  if(!Number.isFinite(when)||when>last+1000||now-when>=1800000)break;
  if(row.sender!=="user"&&row.sender!=="eli")break;
  if(typeof row.body!=="string")break;
  ordered.unshift(row);
  last=when;
 }
 return ordered;
}
export function needsAntecedent(message:string){
 return /^(?:(?:y |entonces )?(?:ahora|que hago ahora|por que|que sigue|como seguimos)|(?:continua|sigue|sigamos|retoma)(?: donde (?:lo dejamos|quedamos))?|hazlo (?:mas corto|mas breve|de nuevo)|(?:y )?(?:esa|ese|eso|lo anterior)|explicamelo|resumelo|dame mas detalles)$/.test(clean(message));
}

// A correction can change the answer even if the new message looks short.
// Use user-supplied values, not the preceding assistant's conclusion.
export function numericRevision(message:string){
 const text=clean(message);
 return /\d/.test(text)&&/\b(?:me equivoque|me confundi|corri[gj]o|correccion|en realidad|quise decir|queria decir|perdon|eran|en vez de|en lugar de|si (?:fueran|son|cambiamos)|cambia (?:el |la )?(?:valor|cantidad|total)|ahora (?:son|tengo|hay))\b/.test(text);
}

// Only accept explicit, active preferences. Neither arbitrary memory text
// nor a prior model output becomes a prompt or an authorization.
export async function savedStyle(rpc:Rpc):Promise<Style>{
 try{
  const res=await rpc("eli_memory_manage",{p_action:"match",p_id:null,p_text:"respuestas"},1500);
  if(!res.ok)return "natural";
  for(const row of await res.json()){
   if(row?.kind!=="note"||typeof row.note!=="string"||row.archived_at||row.completed_at)continue;
   const pref=clean(row.note).match(/^(?:(?:prefiero|quiero|dame) )?respuestas (breves|cortas|detalladas|naturales)(?: y naturales)?$/);
   if(pref)return pref[1]==="detalladas"?"detallado":pref[1]==="naturales"?"natural":"breve";
  }
 }catch{ /* Optional memory must never block a report. */ }
 return "natural";
}
const count=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const amount=(n:number,single:string,multiple:string)=>n+" "+(n===1?single:multiple);
const jobs:Record<string,string>={
 "eli-control-monitor":"la supervisión", "whatseli-staff-reminders":"los recordatorios del equipo",
 "whatseli-push-dispatch":"el envío de avisos","whatseli-agenda-checkin":"el seguimiento de la agenda",
 "eli-diagnostic-tasks":"los diagnósticos"
};
const services=new Set(["EDDELI","WhatsEli","Blogger","GitHub","Club ELI · API"]);
const age=(stamp:unknown,now:number)=>typeof stamp==="string"?now-Date.parse(stamp):NaN;
const fresh=(stamp:unknown,now:number)=>age(stamp,now)>=-60000&&age(stamp,now)<=2400000;
const cuba=(now:number)=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Havana",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(now));
const dayOf=(offset:number,now:number)=>new Date(Date.parse(cuba(now))+offset*86400000).toISOString().slice(0,10);

export function interpretStatus(data:any,style:Style,advice:boolean,now=Date.now(),partial=()=>{}){
 const unavailable="no pude comprobar el estado de EDDELI con datos recientes. Conviene repetir la consulta antes de tomar decisiones.";
 if(!fresh(data?.consultado,now)||!Array.isArray(data.servicios)||!Array.isArray(data.automatizaciones))return unavailable;
 const urgent:string[]=[],uncertain:string[]=[],normal:string[]=[];
 let expected=false,limited=false,unknown=false;
 let priority="";
 const urgentJob=(name:string)=>{
  if(name==="whatseli-push-dispatch")return "Comprobaría si los últimos avisos llegaron al teléfono antes de reenviarlos.";
  if(name==="whatseli-staff-reminders")return "Revisaría qué citas siguen sin recordatorio para evitar enviar dos veces el mismo aviso.";
  if(name==="eli-control-monitor")return "Revisaría cuándo se actualizó el monitor por última vez antes de dar por válidos sus datos.";
  return "Revisaría el historial de esa tarea antes de intentar reactivarla.";
 };
 for(const service of data.servicios){
  const name=services.has(service?.nombre)?service.nombre:"un servicio";
  if(Number(service?.http)===429){
   limited=true;
   uncertain.push("La última consulta a "+name+" alcanzó el límite de peticiones. Eso por sí solo no indica una caída.");
  }else if(!fresh(service?.medido,now))uncertain.push("Falta una comprobación reciente de "+name+".");
  else if(service.estado==="normal_prueba_sin_credenciales"&&name==="Club ELI · API"&&Number(service.http)===401)expected=true;
  else if(service.estado==="fallo_de_sonda_confirmado"){
   urgent.push("La comprobación de "+name+" falló varias veces.");
   priority||="Probaría el acceso a "+name+" para comprobar si también falla al usarlo.";
  }
  else if(service.estado==="normal_en_sonda"&&Number(service.http)>=200&&Number(service.http)<400)normal.push(name);
  else uncertain.push("No pude confirmar el acceso a "+name+".");
 }
 for(const job of data.automatizaciones){
  const label=Object.hasOwn(jobs,job?.nombre)?jobs[job.nombre]:"una tarea automática";
  if(job?.activa===false||job?.resultado==="failed")priority||=urgentJob(job.nombre);
  if(job?.activa===false)urgent.push("Hay una tarea desactivada que afecta a "+label+".");
  else if(job?.resultado==="failed")urgent.push("Falló la última ejecución de "+label+".");
  else if(job?.activa!==true||job?.resultado!=="succeeded")unknown=true;
 }
 if(!data.servicios.length)uncertain.push("Faltan las comprobaciones de acceso.");
 if(unknown||!data.automatizaciones.length)uncertain.push("Falta confirmar el resultado de algunas tareas automáticas.");
 if(uncertain.length)partial();
 const lines=[...urgent,...uncertain];
 if(!lines.length)lines.push("Las comprobaciones disponibles no muestran fallos.");
 const action=priority?priority:
  limited?"Esperaría antes de volver a consultar el servicio limitado.":uncertain.length?"Repetiría las comprobaciones pendientes.":"No veo motivos en estos datos para hacer cambios.";
 const first=lines.shift()!;
 const output=["al revisar EDDELI vi que "+first[0].toLowerCase()+first.slice(1)];
 if(style==="breve"&&lines.length&&!urgent.length)output.push((lines.length===1?"Queda ":"Quedan ")+amount(lines.length,"aviso adicional","avisos adicionales")+".");
 else output.push(...lines);
 if(style!=="breve"){
  if(normal.length)output.push(normal.join(", ")+(normal.length===1?" respondió":" respondieron")+" a la prueba de acceso.");
  if(expected)output.push("El Club pidió iniciar sesión, como se esperaba en una prueba sin credenciales.");
  output.push("Esta revisión solo cubre el acceso y las tareas automáticas.");
 }
 if(style==="detallado")output.push((data.automatizaciones.length===1?"Se revisó ":"Se revisaron ")+amount(data.automatizaciones.length,"tarea automática","tareas automáticas")+". Para ver los códigos y las horas, pide «diagnóstico integral».");
 if(advice||urgent.length||uncertain.length)output.push(action);
 return output.join(" ").slice(0,2300);
}

function interpretDay(data:any,day:string,intent:Intent,style:Style){
 const stats=data?.days?.[day];
 const label=day.split("-").reverse().join("/");
 const miss="no pude comprobar la agenda del "+label+" en Cuba. Vuelve a consultarla antes de confirmar horarios.";
 if(typeof data?.club_verified!=="boolean"||!stats)return miss;
 const {reserved,completed,pending,to_confirm:requests}=stats;
 if(![reserved,completed,pending,requests].every(count)||completed>reserved||pending!==reserved-completed+requests)return miss;
 const lines=["para el "+label+" en Cuba, "+(data.club_verified?"":"solo tengo datos de EDDELI porque el Club no respondió. " + "En EDDELI, ")+
  (intent.topic==="pendientes"?"hay "+amount(pending,"pendiente","pendientes"):(reserved===1?"figura ":"figuran ")+amount(reserved,"cita programada","citas programadas"))+"."];
 if(style!=="breve"||intent.topic==="pendientes")lines.push("Hay "+amount(reserved-completed,"cita confirmada sin realizar","citas confirmadas sin realizar")+" y "+amount(requests,"solicitud por confirmar","solicitudes por confirmar")+".");
 else if(requests)lines.push("Además hay "+amount(requests,"solicitud por confirmar","solicitudes por confirmar")+".");
 if(style==="detallado")lines.push("El registro muestra "+amount(completed,"cita realizada","citas realizadas")+". Las solicitudes aún no son citas confirmadas.");
 if(!data.club_verified)lines.push("Comprueba el Club antes de ofrecer horarios.");
 else if(requests&&intent.offset<0)lines.push("Revisaría si hay que actualizar el estado de las solicitudes de ese día.");
 else if(requests)lines.push("Revisaría primero "+(requests===1?"la solicitud pendiente":"las solicitudes pendientes")+" para evitar cruces de horario.");
 else if(intent.advice)lines.push(pending?"Revisaría las citas que siguen abiertas.":"No hay solicitudes por confirmar en esta consulta.");
 return lines.join(" ");
}

export async function ownerDialogue(identity:string,message:string,history:()=>Promise<Row[]>,rpc:Rpc,now=Date.now()){
 if(identity!=="owner")return null;
 const text=clean(message);
 if(!direct(text)&&!dayFollow.test(text)&&!follow.test(text))return null;
 const intent=resolveIntent(message,direct(text)?[]:await history().catch(()=>[]),now);
 if(!intent)return null;
 const day=dayOf(intent.offset,now);
 const status=intent.topic==="estado";
 const choice=status?{name:"diagnostico",args:{area:"general"}}:
  {name:"agenda",args:{desde:day,hasta:day,vista:intent.topic==="pendientes"?"pendientes":"programadas"}};
 const [result,style]=await Promise.all([
  executeOperationalTool(choice,rpc,day,true),intent.style||savedStyle(rpc)
 ]);
 const summary="summary" in result?result.summary:null;
 let partial=result.status==="partial";
 const answer=status?interpretStatus(summary,style,!!intent.advice,now,()=>{partial=true}):interpretDay(summary,day,intent,style);
 return {answer,verified:!partial&&result.status==="verified"&&!answer.startsWith("no pude"),partial:partial&&!answer.startsWith("no pude")};
}
