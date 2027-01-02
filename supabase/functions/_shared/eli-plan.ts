// Read-only constraints. Text never chooses an RPC, grant or external action.
export type Plan = {goal:number; blocked:number[]; drafts:number; channel:string; cap:number|null; balance:boolean; issue?:string};
const names=["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
export const dayName=(d:string)=>names[new Date(d+"T00:00:00Z").getUTCDay()];
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();
const numbers="cero un dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve treinta".split(" ");
export function numericWords(s:string){
 return normalize(s).replace(/\b([a-z]+)(?= (?:nuevas? )?(?:citas?|turnos?|reservas?|anuncios?|publicacion(?:es)?|mensajes?|textos?|borrador(?:es)?|copys?|ideas?|ejemplos?|propuestas?|opciones?|versiones?|frases?|por dia|diarias?|al dia)\b)/g,
  w=>{const n=numbers.indexOf(/^(?:una|uno)$/.test(w)?"un":w);return n<1?w:String(n)});
}
const days="(?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?|(?:los )?fines de semana|fin de semana|entre semana)";
const dayList=new RegExp("\\b(?:no (?:trabaj\\w*|abr\\w*|atiend\\w*|atend\\w*|puedo|cuent\\w*|incluy\\w*|quiero|hay citas)|sin(?: (?:trabajar|abrir|atender|incluir|contar|citas))?|excepto|salvo|menos|excluy\\w*|evita\\w*|descans\\w*|cerramos|cerrado|solo|solamente|unicamente|de)(?: (?:el|los|en|para))? ("+days+"(?:(?:, ?| (?:y|ni|o|a) )(?:los |el )?"+days+")*)\\b","g");
const dayToken=new RegExp("\\b"+days+"\\b","g");
const asDay=(s:string)=>/fin/.test(s)?[0,6]:s==="entre semana"?[1,2,3,4,5]:[names.map(normalize).findIndex(x=>s===x||s===x+"s")];
const draftRe=/\b(?:(\d{1,3}) )?(?:anuncios?|publicacion(?:es)?|mensajes?|textos?|borrador(?:es)?|copys?)\b/g;
const unsafe=/[@<>$€%#]|https?:|www\.|\d{7,}|\b(?:confirma\w*|reserva para|contrata|compra|ejecuta|repara|restablece|manda\w*|envia\w*|publica(?:r|lo|la|los|las)?|guarda|recuerda|borra|elimina|cancel\w*|verifica|consulta\w*|busca\w*|investiga\w*|disponibilidad|ingresos|cuenta|telefono|correo|secreto|token|clave|credencial\w*|contrasena|pago\w*|agenda real|datos reales|gsk_|sb_secret_)\b/;
const dayIssue="¿Qué días debo incluir y cuáles debo dejar libres? El salón cierra los lunes.";
const weekIssue="¿Quieres contar los próximos siete días desde mañana o solo los días que quedan de esta semana?";
export function planDetails(message:string,goal:number,balance=false):Plan|null{
 const s=numericWords(message);
 if(!Number.isSafeInteger(goal)||goal<1||goal>999||unsafe.test(s))return null;
 const blocked=new Set([1]);
 const plan:Plan={goal,blocked:[1],drafts:1,channel:"",cap:null,balance};
 const fail=(issue:string)=>({...plan,issue});
 if(/\b(?:esta semana|semana (?:actual|que viene|proxima)|proxima semana|desde hoy|a partir de hoy)\b/.test(s))return fail(weekIssue);
 if(/\b(?:no (?:quiero|necesito|busco|puedo|deseo)(?: (?:tener|conseguir|alcanzar|lograr|captar|reservar|hacer))? (?:las )?\d+|ya (?:tengo|hay|tenemos)|en lugar de|por persona|cada semana|por semana)\b/.test(s))return null;
 const channels=[...new Set(s.match(/\b(?:instagram|facebook|whatsapp|tiktok)\b/g)||[])];
 if(channels.length>1)return fail("¿Cuántos textos quieres para cada red?");
 plan.channel=({instagram:"Instagram",facebook:"Facebook",whatsapp:"WhatsApp",tiktok:"TikTok"} as Record<string,string>)[channels[0]]||"";
 if(/\b(?:reparte por servicio|durante la noche|por la tarde|por la manana|a partir de las|a las|horarios?|excluir fechas|ingresos|en (?:ingles|italiano|frances|aleman|portugues)|idiomas?|traduce|hashtags?|guion\w*|imagenes?|palabras|caracteres|promocion de|por ciento|descuento de|precios?|presupuesto de|horas?|videos?)\b/.test(s))
  return fail("Hay condiciones adicionales. ¿Quieres que prepare primero el reparto de citas y después trabajemos el contenido por separado?");
 const drafts=[...s.matchAll(draftRe)];
 if(/\b(?:no (?:quiero|incluyas|hagas|prepares|escribas)(?: ningun)? (?:anuncios?|mensajes?|borrador\w*|textos?|publicacion\w*)|sin (?:anuncios?|mensajes?|borrador\w*|textos?|publicacion\w*)|solo (?:el )?(?:plan|reparto))\b/.test(s))plan.drafts=0;
 else if(drafts.length>1||/\b(?:varios|varias|algunos|algunas) (?:mensajes|textos|anuncios|publicaciones|borradores)\b/.test(s))return fail("¿Cuántos textos en total necesitas para el plan?");
 else if(drafts.length)plan.drafts=Number(drafts[0][1]||1);
 if((drafts.length>0&&plan.drafts===0&&!/\b(?:sin|no|solo)\b/.test(s))||plan.drafts>5)return fail("Puedo preparar entre uno y cinco textos en este plan. ¿Cuántos quieres en la primera tanda?");
 if(channels.length&&!drafts.length&&plan.drafts) return fail("¿Cuántos textos quieres para "+plan.channel+"?");
 let rest=s.replace(/\b(?:como maximo|maximo(?: de)?|hasta|no mas de|a lo sumo|tope de) (\d{1,3})(?: (?:turnos?|reservas?|citas?))? (?:por dia|al dia|diari[ao]s?)\b/g,(_,v)=>{
   if(plan.cap!==null)plan.issue="¿Cuál es el máximo de citas por día?";
   plan.cap=Number(v);return " ";
 });
 if(plan.issue)return plan;
 let only=false;
 rest=rest.replace(dayList,(full,value:string)=>{
  const tokens=value.match(dayToken)||[];
  let list=tokens.flatMap(asDay);
  if(/\ba\b/.test(value)){
   if(list.length!==2){plan.issue=dayIssue;return " "}
   const [start,end]=list;list=Array.from({length:(end-start+7)%7+1},(_,i)=>(start+i)%7);
  }
  if(/^de /.test(full)&&!/\ba\b/.test(value)){plan.issue=dayIssue;return " "}
  if(/^(?:solo|solamente|unicamente|de) /.test(full)){
   if(only)plan.issue=dayIssue;
   only=true;
   for(let i=0;i<7;i++)if(!list.includes(i))blocked.add(i);
  }else for(const i of list)blocked.add(i);
  return " ";
 });
 if(/\b(?:no quiero|sin incluir|menos de|al menos|no mas|como mucho|alrededor de|cada una|servicios?|pestanas|unas|ofertas?|promociona\w*|debe\w*|con la condicion|siempre que)\b/.test(rest.replace(/\bno quiero (?:mensajes?|anuncios?|textos?|borrador\w*|publicacion\w*)\b/g," ")))return fail("Hay otra condición que no puedo aplicar con certeza. ¿Cómo quieres que la tenga en cuenta en el reparto o en los textos?");
 if(plan.issue||rest.match(dayToken)||blocked.size===7||/\b(?:diari\w*|festivos?|feriados?|cerrad\w*|fines?|laborables|excepto|salvo|limite|maximo|minimo|cada dia|por dia|al dia|solo (?:el |los )?dias|quincena)\b/.test(rest)){
  return fail(dayIssue);
 }
 rest=rest.replace(new RegExp("\\b"+goal+" (?:nuevas? )?(?:citas|reservas|turnos)\\b")," ").replace(/\b(?:7|siete) dias\b|\b1 semana\b/," ").replace(draftRe," ");
 if(/\d/.test(rest))return fail("Veo más de una cantidad. ¿Cuál es la meta total, cuántas citas caben por día y cuántos textos necesitas?");
 plan.blocked=[...blocked].sort();
 return plan;
}
export function splitGoal(start:string,plan:Plan){
 const stamp=Date.parse(start+"T00:00:00Z");
 if(!Number.isFinite(stamp)||!Number.isSafeInteger(plan.goal)||plan.goal<1||plan.goal>999||plan.issue||!plan.blocked.includes(1)||plan.blocked.some(d=>!Number.isInteger(d)||d<0||d>6)||plan.cap!==null&&(!Number.isSafeInteger(plan.cap)||plan.cap<0))return null;
 const dates=Array.from({length:7},(_,i)=>new Date(stamp+86400000*(i+1)).toISOString().slice(0,10)).filter(d=>!plan.blocked.includes(names.indexOf(dayName(d))));
 if(!dates.length)return null;
 const quota=dates.map((_,i)=>Math.floor(plan.goal/dates.length)+Number(i<plan.goal%dates.length));
 if(!checkedDistribution(start,plan,dates,quota))return null;
 return {dates,quota};
}
// Validate independently of the allocation algorithm, also when a correction changes the goal.
export function checkedDistribution(start:string,plan:Plan,dates:string[],quota:number[]){
 if(dates.length!==quota.length||!dates.length||new Set(dates).size!==dates.length||dates.length!==7-new Set(plan.blocked).size)return false;
 const day=Date.parse(start+"T00:00:00Z");
 return dates.every((d,i)=>{
  const time=Date.parse(d+"T00:00:00Z"),weekday=new Date(time).getUTCDay();
  return time>day&&time<=day+7*86400000&&weekday!==1&&!plan.blocked.includes(weekday)&&Number.isSafeInteger(quota[i])&&quota[i]>=0&&(plan.cap===null||quota[i]<=plan.cap)
 })&&quota.reduce((a,b)=>a+b,0)===plan.goal;
}
export function draftsFor(plan:Plan,first:string){
 const texts=[first,"¿Prefieres venir por la mañana o por la tarde? Cuéntanos qué servicio buscas y revisamos los horarios contigo.","¿Tienes una ocasión especial cerca? Cuéntanos qué look tienes en mente y para qué día lo necesitas. Revisamos la agenda contigo.","Un ratito para ti también cuenta. Escríbenos qué día te queda cómodo y te orientamos para elegir el servicio.","¿Dudas entre dos estilos? Cuéntanos qué resultado te gustaría y te ayudamos a elegir antes de pedir tu cita."];
 const chosen=texts.slice(0,plan.drafts);
 if(chosen.length!==plan.drafts||new Set(chosen.map(normalize)).size!==plan.drafts)throw Error("draft count");
 if(!chosen.length)return "";
 const label=plan.channel?" para "+plan.channel:" para compartir";
 return "\n"+(chosen.length===1?"Borrador":chosen.length+" borradores")+label+"\n"+chosen.map((t,i)=>(chosen.length>1?(i+1)+". ":"")+"«"+t+"»").join("\n");
}
