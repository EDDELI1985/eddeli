const date = { type: "string", description: "Fecha del salón en Cuba, formato YYYY-MM-DD" };
const dates = { desde:date, hasta:date };
const views = ["creadas","programadas","personas","realizadas","pendientes","canceladas","disponibilidad","previsto","cobrado","resumen"];
const catalog = {
 agenda: { description:"Busca reservas EDDELI y Club ELI por fechas. Elige disponibilidad para horarios libres. Elige creadas para las hechas o recibidas durante el período, programadas para la fecha de la cita, personas para quién tiene cita, previsto para importes previstos y cobrado para dinero registrado. Elige resumen para varias métricas de agenda.", properties:{...dates,vista:{type:"string",enum:views}} },
 gift_cards: { description:"Tarjetas de regalo ELI Gift Card generadas entre fechas, importes y estado de emisión", properties:dates },
 club: { description:"Club de Fans ELI: socias, membresías activas, sellos, visitas y canjes", properties:{} },
 academia: { description:"Alumnado, estudiantes aprobados, matrículas, cursos y certificados de ELI BEAUTY ACADEMY", properties:{} },
 servicios: { description:"Catálogo de servicios del salón: categorías, precios originales en CUP. En filtro indica el servicio o categoría pedidos, o una cadena vacía para el catálogo.", properties:{filtro:{type:"string"}} },
 diagnostico: { description:"Incidencias verificadas y estado operativo de EDDELI. Selecciona la categoría pertinente a la pregunta.", properties:{area:{type:"string",enum:["general","access","academy","delivery","resources"]}} },
 elianne: { description:"Estado de los seguimientos programados con la representante Elianne", properties:{} },
};
export const modelTools = Object.entries(catalog).map(([name,{description,properties}]) => ({
 type:"function",function:{name,description,parameters:{type:"object",properties,required:Object.keys(properties),additionalProperties:false}},
}));

const normalize = (value:string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const isDay = (value:unknown):value is string =>
 typeof value==="string" && /^20\d\d-\d\d-\d\d$/.test(value) &&
 Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
const count = (value:unknown):value is number => typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;
const money = (value:unknown):value is number => typeof value==="number" && Number.isFinite(value) && value>=0;
const cup = (value:number) => new Intl.NumberFormat("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2}).format(value)+" CUP";
const field = (value:unknown) => typeof value==="string" ? value.replace(/[\x00-\x1f\x7f]/g," ").trim().slice(0,120) : "";
const labelDay = (value:string) => value.split("-").reverse().join("/");
const havanaDate = (value=new Date()) => new Intl.DateTimeFormat("en-CA",{timeZone:"America/Havana",year:"numeric",month:"2-digit",day:"2-digit"}).format(value);
const offsetDay = (value:string,offset:number) => new Date(Date.parse(value)+offset*86400000).toISOString().slice(0,10);
type Rpc = (name:string, args:Record<string,unknown>, timeout?:number)=>Promise<Response>;
type Args = { desde?:string; hasta?:string; vista?:string; filtro?:string; area?:string };
type Selection = { name:string; args:Args };

export function fallbackOperationalTools(message:string,history:Record<string,string>[],today=havanaDate()):Selection[] {
 const current = normalize(message).replace(/\b(?:ctas?|citz|sitas)\b/g,"citas").replace(/\b(?:resrvas|resrva)\b/g,"reservas").replace(/\bmnn\b/g,"manana");
 const follows = /^(?:[¿¡ ]*y\b|[¿¡ ]*(?:para|el)\s+(?:hoy|manana|ayer))/.test(current);
 const previous = follows ? normalize(history.filter(row=>row.sender==="user").at(-1)?.body||"") : "";
 const text = previous+" "+current;
 const explicit = current.match(/\b20\d\d-\d\d-\d\d\b/g)?.filter(isDay);
 const offset = /pasado manana/.test(current)?2:/\bmanana\b/.test(current)?1:/anteayer/.test(current)?-2:/\bayer\b/.test(current)?-1:0;
 const desde = explicit?.[0]??offsetDay(today,offset);
 const hasta = explicit?.[1]??desde;
 const result:Selection[]=[];
 const gift = /gift|tarjetas? (?:de regalo|regalo)/.test(text);
 if(gift) result.push({name:"gift_cards",args:{desde,hasta}});
 if(/\b(?:academia|estudiant|alumn|matricul|certificad|curso)/.test(text)) result.push({name:"academia",args:{}});
 if(/\b(?:socias?|club|carnets?|sellos?|canjes?|beneficios?)\b/.test(text)&&!gift) result.push({name:"club",args:{}});
 if(/\b(?:problemas?|incidencias?|automatizaci\w*|notificaci\w*|whatseli|push|groq|fallos?|ca[iy]d[ao]|monitor)\b/.test(text)) {
  const area=/notific|whatseli|mensaj|push/.test(text)?"delivery":/groq|cuota/.test(text)?"resources":"general";
  result.push({name:"diagnostico",args:{area}});
 }
 const agenda = /horarios? (?:libres?|disponibles?)|disponibilidad/.test(text)||/\b(?:citas?|agenda|reservas?|turnos?|cobr\w*|ingresos?)\b/.test(text);
 if(agenda&&!gift){
  const intents = /horarios? (?:libres?|disponibles?)|disponibilidad/.test(text)?["disponibilidad"]:follows && /\bpara (?:hoy|manana|ayer|pasado manana)\b/.test(current) && !/\bquien(?:es)?\b|pendient|cobr|previst/.test(text) ? ["programadas"] : /cancel/.test(text)?["canceladas"]:/cuanto|importe|dinero|ingresos|total/.test(text)&&/previst|esper|estim/.test(text)&&/real|recib|cobramos|cobrado/.test(text)?["previsto","cobrado"]:
   /previst|esperamos cobr|estim|facturaremos/.test(text)?["previsto"]:/cobrado|cobramos|cobro real|recibimos|ingresos/.test(text)?["cobrado"]:
   /\bquien(?:es)?\b|nombres|list(?:a|ame|ado)/.test(text)?["personas"]:/realizad|atendid/.test(text)?["realizadas"]:/pendient/.test(text)?["pendientes"]:
   /(?:hech[ao]|hiz|cread|entrar|entraron|llegar|llegaron|nuevas?|hicieron|hicimos|reservaron|pidieron|pedid)/.test(text)?["creadas"]:["programadas"];
  for(const vista of intents) result.push({name:"agenda",args:{desde,hasta,vista}});
 }
 if(!agenda&&!gift&&/\b(?:servicios?|precios?|tarifas?)\b/.test(text)) result.push({name:"servicios",args:{filtro:""}});
 return result.slice(0,3);
}

const titles:Record<string,string> = {
 agenda:"Agenda de EDDELI y Club ELI",gift_cards:"ELI Gift Card",club:"Club de Fans ELI",
 academia:"ELI BEAUTY ACADEMY",servicios:"Catálogo del salón",diagnostico:"Operación de EDDELI",elianne:"Seguimiento de Elianne",
};
export const privateEvidencePrefix = "Consulta privada de EDDELI";

function agendaText(data:any,from:string,to:string,view:string):string|null {
 if(typeof data.club_verified!=="boolean")return null;
 const lines=data.club_verified?[]:["Cobertura parcial. La fuente del Club ELI no respondió. Las cifras siguientes corresponden solo a EDDELI."];
 for(let day=from;day<=to;day=offsetDay(day,1)){
  const stats=data.days?.[day], receipt=data.receipts?.[day], created=data.created?.[day], cancellations=data.cancellations?.[day];
  if(!stats||![stats.reserved,stats.completed,stats.pending,stats.to_confirm,stats.rejected,stats.paid_without_amount,created,receipt?.count,cancellations?.recorded,cancellations?.scheduled].every(count)||!money(stats.expected)||!money(receipt.total))return null;
  const details:Record<string,string> = {
   creadas: `${created} reservas creadas durante el día.`,
   programadas: `${stats.reserved} citas programadas, ${stats.confirmed??(stats.reserved-stats.completed)} confirmadas sin realizar, ${stats.to_confirm} solicitudes por confirmar.`,
   personas: `${stats.reserved} citas programadas, ${stats.to_confirm} solicitudes por confirmar.`,
   realizadas: `${stats.completed} citas con realización registrada.`,
   pendientes: `${stats.pending} pendientes, incluidas ${stats.to_confirm} por confirmar.`,
   canceladas: `Se registraron ${cancellations.recorded} cancelaciones durante ese día y ${cancellations.scheduled} de citas para esa fecha. EDDELI desde el 11/12/2026. ${cancellations.club_since?"Club desde "+cancellations.club_since+". No hay cobertura anterior del Club.":"Historial del Club sin verificar."}`,
   disponibilidad: Array.isArray(stats.available)?"Horarios libres en Cuba · "+(stats.available.join(", ")||"ninguno")+". Confirma de nuevo antes de reservar.":"Disponibilidad sin verificar.",
   previsto: `${cup(stats.expected)} de importe previsto en ${stats.reserved} citas programadas.`,
   cobrado: `${cup(receipt.total)} en ${receipt.count} cobros con importe registrados en WhatsEli durante el día. Club ELI no conserva el importe cobrado de todas sus visitas.`,
  };
  if(stats.paid_without_amount>0) details.cobrado+=` Hay ${stats.paid_without_amount} citas de ese día realizadas sin importe verificable.`;
  lines.push(`${labelDay(day)} (Cuba). ${view==="resumen"?Object.entries(details).filter(([name])=>name!=="personas").map(([,value])=>value).join(" "):details[view]}`);
 }
 if(view==="personas"){
  if(!Array.isArray(data.appointments)||!count(data.appointment_total))return null;
  for(const item of data.appointments.filter((item:any)=>["booked","done"].includes(item.state)).slice(0,18)){
   if(!isDay(item.booking_day))return null;
   lines.push(`• ${labelDay(item.booking_day)} ${field(item.booking_time).slice(0,5)} · ${field(item.customer)||"nombre no disponible"}${field(item.service)?" · "+field(item.service):""}`);
  }
  if(data.appointment_total>18)lines.push("Listado limitado a 18 citas. Puedes consultar una sola fecha para acotarlo.");
 }
 return lines.join("\n");
}

function evidenceText(name:string,data:any,args:Args,from:string,to:string):string|null {
 if(!data||typeof data!=="object")return null;
 if(name==="agenda")return agendaText(data,from,to,args.vista!);
 if(name==="club"&&[data.members,data.active,data.visits,data.scans,data.benefits_used].every(count))
  return `${data.active} membresías activas de ${data.members} registradas. Visitas: ${data.visits}. Escaneos de sellos: ${data.scans}. Visitas con beneficio canjeado: ${data.benefits_used}.`;
 if(name==="academia"&&[data.students,data.approved,data.courses,data.published,data.approved_enrollments,data.certificates].every(count))
  return `${data.students} perfiles de estudiantes, ${data.approved} aprobados. Matrículas aprobadas: ${data.approved_enrollments}. Cursos: ${data.courses}, ${data.published} publicados. Certificados: ${data.certificates}.`;
 if(name==="gift_cards"&&count(data.count)&&Array.isArray(data.items)){
  if(data.items.some((item:any)=>!money(item.amount)||typeof item.issued!=="boolean"))return null;
  const lines=data.items.slice(0,15).map((item:any)=>`• ${field(item.holder)} · ${cup(item.amount)} · diseño ${item.design} · ${item.issued?"emitida":"pendiente de emisión"} · ${field(item.id)}`);
  if(data.count>lines.length)lines.push(`Se muestran ${lines.length} solicitudes.`);
  return [`${labelDay(from)}${from===to?"":" a "+labelDay(to)} (Cuba). ${data.count} solicitudes de tarjetas generadas.`,...lines].join("\n");
 }
 if(name==="servicios"&&count(data.count)&&Array.isArray(data.items)){
  const filter=normalize(args.filtro||"").trim();
  const items=data.items.filter((item:any)=>normalize(field(item.category)+" "+field(item.name)).includes(filter));
  if(items.some((item:any)=>!money(item.price)))return null;
  return [`${items.length} servicios del catálogo EDDELI${filter?" que coinciden con la búsqueda":""}.`,...items.slice(0,16).map((item:any)=>`• ${field(item.name)} · ${cup(item.price)}`),...(items.length>16?["Se muestran los primeros 16 servicios."]:[])].join("\n");
 }
 return null;
}

export function operationalToolKey({name,args}:Selection){
 return JSON.stringify([name,args.desde,args.hasta,args.vista,args.filtro,args.area]);
}

export async function executeOperationalTool(selection:Selection,rpc:Rpc,today=havanaDate(),includeSummary=false) {
 const {name,args}=selection;
 const title=titles[name];
 if(!title)return {status:"invalid",text:""};
 try{
  if(name==="elianne"){
   const response=await rpc("whatseli_admin_agenda_checkin",{});
   if(!response.ok)throw Error();
   const data=await response.json();
   if(typeof data.enabled!=="boolean"||![data.sent,data.pending,data.expired].every(count))throw Error();
   return {status:"verified",text:`${title}. Programación ${data.enabled?"activa":"pausada"}. Envíos: ${data.sent}. Pendientes: ${data.pending}. Vencidos: ${data.expired}.`};
  }
  if(name==="diagnostico"){
   if(!["general","access","academy","delivery","resources"].includes(args.area||""))return {status:"invalid",text:""};
   const response=args.area==="general"?await rpc("eli_diagnostic_task",{p_action:"read",p_id:null}):await rpc("eli_internal_diagnostics",{p_area:args.area});
   if(!response.ok)throw Error();
   const data=await response.json();
   if(!data)return {status:"empty",text:title+". No hay medición disponible."};
   if(typeof data.consultado!=="string"||!Number.isFinite(Date.parse(data.consultado)))throw Error();
   if(args.area==="general"){
    if(!Array.isArray(data.servicios)||!Array.isArray(data.automatizaciones))throw Error();
    const services=data.servicios.slice(0,8).map((service:any)=>`• ${field(service.nombre)} · ${field(service.estado).replaceAll("_"," ")}${service.http?" (HTTP "+service.http+")":""}${field(service.medido)?" · "+field(service.medido):""}`);
    const alerts=data.automatizaciones.filter((job:any)=>job.activa===false||/fail|error/i.test(job.resultado||"")).slice(0,8);
    return {...(includeSummary?{summary:{consultado:data.consultado,servicios:data.servicios,automatizaciones:data.automatizaciones}}:{}),status:"verified",text:[`${title} · ${data.consultado}`,...services,`Automatizaciones observadas: ${data.automatizaciones.length}. Inactivas o con fallo registrado: ${alerts.length}.`,...alerts.map((job:any)=>`• ${field(job.nombre)} · ${field(job.resultado)||"inactiva"}`),field(data.limites)].join("\n")};
   }
   if(!data.resultados||Array.isArray(data.resultados)||typeof data.resultados!=="object")throw Error();
   return {status:"verified",text:[`${title} · ${data.consultado}`,...Object.entries(data.resultados).slice(0,12).map(([label,value])=>`• ${label}: ${value??"sin medición"}`),field(data.limites)].join("\n")};
  }
  const dated=name==="agenda"||name==="gift_cards";
  const from=dated?args.desde:today;
  const to=dated?args.hasta:today;
  if(!isDay(from)||!isDay(to)||to<from||Date.parse(to)-Date.parse(from)>3*86400000||
    name==="agenda"&&!views.includes(args.vista||""))return {status:"invalid",text:title+". Indica un intervalo de hasta cuatro días."};
  const response=await rpc("eli_chat_operational_read",{p_domain:name,p_from:from,p_to:to},6500);
  if(!response.ok)throw Error();
  const result=await response.json();
  if(result.domain!==name||result.from!==from||result.to!==to)throw Error();
  const text=evidenceText(name,result.data,args,from,to);
  if(!text)throw Error();
  return {...(includeSummary&&name==="agenda"?{summary:{days:result.data.days,club_verified:result.data.club_verified}}:{}),status:name==="agenda"&&!result.data.club_verified?"partial":"verified",text:title+"\n"+text};
 }catch{
  return {status:"unavailable",text:title+". No pude verificar la fuente en esta consulta."};
 }
}
