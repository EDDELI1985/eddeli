import {splitGoal,dayName,draftsFor,type Plan} from "./eli-plan.ts";
// Read-only analytics. No model output is used as a command, query or amount.
type Day={date:string,value:number};
type Seen={date:string,filled:boolean|null};
type Rpc=(name:string,args:Record<string,unknown>)=>Promise<Response>;
type Feature="aprendizaje"|"pronostico"|"plan"|"ayuda";
export type Pick=(question:string,choices:string[],context:string)=>Promise<string|null>;
const norm=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/^[¿¡ ]*(?:eli[, ]+)?[¿¡ ]*/,"").replace(/[.!? ]+$/,"").trim();
const num=(n:number)=>n.toLocaleString("es-ES",{maximumFractionDigits:1});
const stamp=(d:string)=>Date.parse(d+"T00:00:00Z");
const valid=(s:string)=>typeof s==="string"&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(stamp(s))&&new Date(stamp(s)).toISOString().slice(0,10)===s;
const shift=(day:string,n:number)=>new Date(stamp(day)+n*86400000).toISOString().slice(0,10);
const monday=(d:string)=>new Date(stamp(d)).getUTCDay()===1;
const show=(d:string)=>d.split("-").reverse().join("/");
const start=/^(?:mi balance de aprendizaje|que aprendiste (?:del salon|de (?:mis |las )?(?:citas|reservas|resultados))|como has aprendido de mis reservas)$/;
const predict=/^(?:(?:dame (?:un |el )?)?pronostico (?:de |del )?(?:reservas|citas|salon)|(?:predice|estima) (?:mis |las )?(?:reservas|citas)|cuantas (?:reservas|citas) (?:puedo esperar|preves|esperas))(?: para (?:el )?(?:proximo dia|manana|siguiente dia de apertura))?$/;
const plan=/^(?:hazme (?:un )?|dame (?:un )?|organiza (?:un )?|quiero (?:un )?)?plan (?:de (?:reservas|citas)(?: para)?|para (?:conseguir |lograr |alcanzar )?)(?:\s*)([1-9]\d{0,2})(?: (?:reservas|citas))?(?: (?:en (?:una |la )?semana|en 7 dias|semanales))?$/;
export function ownerIntent(message:string){
 const s=norm(message),goal=s.match(plan);
 const kind:Feature|null=start.test(s)?"aprendizaje":predict.test(s)?"pronostico":goal?"plan":
  /^(?:mis herramientas de eli|como pruebo (?:las mejoras de )?eli|ayuda de inteligencia)$/.test(s)?"ayuda":null;
 return kind?{kind,goal:goal?Number(goal[1]):0,tomorrow:s.endsWith("manana")}:null;
}
export function localReport(body:string){
 return !!ownerIntent(body)||/^(?:Dairovis, )?(?:en tu balance|para tu meta de|mi estimaci[oó]n|para probar mis herramientas|no tengo suficientes cortes|no pude validar los cortes)/i.test(body);
}
// No free text, history, customer identifiers or exact business counts leave
// the chat through this selector. Parse a single allowed identifier only.
export function selector(secret:string|undefined):Pick{
 return async(question,choices,context)=>{
  if(!secret)return null;
  try{
   const r=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",redirect:"error",signal:AbortSignal.timeout(8500),
    headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},
    body:JSON.stringify({model:"openai/gpt-oss-120b",temperature:0,reasoning_effort:"low",max_completion_tokens:550,
     messages:[{role:"system",content:"Analiza la decisión y devuelve únicamente uno de los identificadores permitidos, sin explicación ni signos."},
     {role:"user",content:JSON.stringify({pregunta:question,contexto:context,opciones:choices})}]})});
   if(!r.ok)return null;
   const obj=await r.json(),c=obj.choices?.[0],value=c?.message?.content?.trim();
   if(c?.finish_reason!=="stop"||!choices.includes(value)||c.message.tool_calls?.length)return null;
   console.info(JSON.stringify({event:"eli_owner_choice",model:obj.model,usage:obj.usage?.total_tokens}));
   return value;
  }catch{return null}
 };
}
const concepts:Record<string,string[]>={
 promocion:["promocion","promociones","oferta","ofertas","descuentos","descuento","publicidad","campana","campanas","anuncios","captar clientas","atraer clientas","dar a conocer","conseguir clientes"],
 agenda:["citas","reservas","agenda","turnos","horarios","disponibilidad","huecos","espacios libres"],
 fidelizacion:["fidelizacion","retencion","clientas frecuentes","vuelvan","regresen","repetir visita","recompensas"],
 abastecimiento:["proveedores","proveedor","abastecimiento","suministros","compras","insumos"],
 rentabilidad:["ganancia","ganancias","margen","margenes","beneficio","rentabilidad"],
 formacion:["academia","cursos","capacitacion","formacion","matriculas","estudios"]
};
const terms=(s:string)=>(" "+norm(s).replace(/[^a-z ]/g," ").replace(/\s+/g," ")+" ");
export function meaning(s:string){
 const input=terms(s);
 return Object.keys(concepts).filter(c=>concepts[c].some(w=>input.includes(" "+w+" ")));
}
export async function semanticMatch(topic:string,items:string[],pick:Pick){
 const keys=meaning(topic);
 if(keys.length!==1)return -1;
 const candidates=items.map((s,i)=>({i,keys:meaning(s)})).filter(item=>item.keys.includes(keys[0]));
 if(!candidates.length)return -1;
 // Ambiguity is resolved locally, never disclosing the conversation itself.
 const specific=norm(topic).split(/\s+/).filter(w=>w.length>=4&&!concepts[keys[0]].some(t=>t.split(" ").includes(w))&&!/^(?:para|sobre|tema|aquello|hacer|como|nuestro|salon|esas|unas|antes)$/.test(w));
 const matching=candidates.filter(c=>specific.every(w=>terms(items[c.i]).includes(" "+w+" ")));
 if(!matching.length)return -1;
 const seen=[...new Set(matching.flatMap(c=>c.keys))];
 const choice=await pick("Elige el tema que coincide con la intención de búsqueda.",[...seen,"ninguno"],
  "Intención: "+concepts[keys[0]].filter(w=>terms(topic).includes(" "+w+" ")).join(", "));
 if(choice!==null&&choice!==keys[0])return -1;
 return matching[0].i;
}
function validate(data:{day:string;days:Day[];slots:Seen[]}){
 if(!valid(data?.day)||!Array.isArray(data.days)||!Array.isArray(data.slots))throw Error("coverage");
 for(const series of [data.days,data.slots]){
  let last="";
  for(const item of series){
   if(!valid(item?.date)||item.date<=last||item.date>=data.day||item.date<shift(data.day,-56))throw Error("date");
   last=item.date;
  }
 }
 if(data.days.some(d=>monday(d.date)||!Number.isSafeInteger(d.value)||d.value<0||d.value>100000)||
    data.slots.some(s=>s.filled!==null&&typeof s.filled!=="boolean"))throw Error("value");
}
const average=(a:number[])=>a.reduce((v,n)=>v+n,0)/a.length;
// Sequential backtest on the last measured opening days, without looking
// ahead. Missing dates are never counted as zero reservations.
export function evaluate(data:{day:string;days:Day[];slots:Seen[]}){
 validate(data);
 const {day,days,slots}=data,values=days.map(d=>d.value);
 const recent=slots.filter(s=>s.filled!==null).slice(-12);
 const hits=recent.filter(s=>s.filled).length;
 const count=recent.length,unknown=slots.filter(s=>s.filled===null).length;
 const failed=count>=5&&hits/count<0.25;
 const methods=[(xs:number[])=>average(xs.slice(-3)),(xs:number[])=>xs.at(-1)!,(xs:number[])=>average(xs.slice(-6))];
 const names=["media de tres cortes","último corte","media de seis cortes"];
 const errors=methods.map(()=>[] as number[]);
 for(let i=Math.max(6,values.length-18);i<values.length;i++){
  const prior=values.slice(0,i);
  methods.forEach((f,j)=>errors[j].push(Math.abs(f(prior)-values[i])));
 }
 const n=errors[0].length;
 const score=errors.map(e=>e.length?average(e):Infinity);
 const winner=score.indexOf(Math.min(...score));
 let next=(data as {closed?:boolean}).closed===true?shift(day,1):day;
 if(monday(next))next=shift(next,1);
 const latest=days.at(-1)?.date;
 const full=days.filter(d=>d.date>=shift(day,-14)).length;
 const ready=n>=3&&full>=8&&!!latest&&latest>=shift(day,-3);
 const forecast=ready?methods[winner](values):null;
 const error=ready?score[winner]:null;
 const evidence=count?"De "+count+" horarios sugeridos con resultado conocido, "+hits+" estaban ocupados al cierre.":"Aún no hay resultados confirmados de los horarios sugeridos.";
 const lesson=evidence+(unknown?" Excluí "+unknown+" sin resultado.":"")+(failed?" Cambiaría de estrategia. Probaría preguntar primero qué franja prefieren, sin insistir en una hora concreta.":count>=5?" Compararía el resultado de cada franja antes de ampliar la prueba.":" Faltan observaciones para cambiar de estrategia.");
 return {next,failed,lesson,n,forecast,error,method:n?names[winner]:null,count,full,latest};
}
export async function ownerAnalysis(identity:string,message:string,rpc:Rpc,pick:Pick,requested?:Plan){
 const intent=requested?{kind:"plan",goal:requested.goal,tomorrow:false}:ownerIntent(message);
 if(!intent||identity!=="owner")return null;
 const reply=(answer:string,partial=false)=>({answer,audit:partial?"razonamiento:parcial":"razonamiento:verificada"});
 if(requested?.issue)return reply(requested.issue,true);
 if(intent.kind==="ayuda")return reply("para probar mis herramientas escribe «Qué aprendiste de mis reservas», «Retoma lo de las ofertas», «Pronóstico de reservas» o «Plan para conseguir 12 reservas en 7 días». El plan queda en este chat y no se envía a nadie.");
 try{
  const res=await rpc("eli_owner_outcomes",{});
  if(!res.ok)throw Error("read");
  const data=await res.json(),e=evaluate(data);
  const review=e.n?" Comparé tres métodos con "+e.n+" cortes posteriores. El de menor error fue "+e.method+".":"";
  const caveat=" No puedo atribuir esos resultados a un aviso concreto.";
  if(intent.kind==="aprendizaje"){
   const choice=await pick("Elige cómo validar el resultado de una prueba de horarios.",["comparar_franjas","medir_respuestas","reunir_datos"],e.count<5?"muestra insuficiente":e.failed?"poca ocupación; interesa entender preferencias":"hay resultados medidos; comparar patrones");
   const tip=e.count<5?"":choice==="medir_respuestas"?" Mediría cuántas consultas terminan en reserva confirmada.":choice==="comparar_franjas"?" Probaría dos franjas en condiciones similares.":"";
   return reply("en tu balance, "+e.lesson[0].toLowerCase()+e.lesson.slice(1)+caveat+review+tip);
  }
  if(intent.tomorrow&&monday(shift(data.day,1)))return reply("mañana es lunes y el salón cierra. Pídeme un pronóstico para el próximo día de apertura.");
  const date=intent.tomorrow?shift(data.day,1):e.next;
  const estimate=e.forecast===null?"no tengo suficientes cortes recientes para estimar las reservas. Necesito al menos nueve en total, ocho en los últimos 14 días y uno en los últimos tres.":
   "mi estimación orientativa para el "+show(date)+" en Cuba es de "+num(e.forecast)+" reservas al corte de las 20 h. "+(e.n<8?"La muestra es pequeña. ":"")+"Error medio histórico de "+num(e.error!)+" reservas en "+e.n+" comparaciones con "+e.method+". No representa disponibilidad ni citas confirmadas para ese día.";
  if(intent.kind==="pronostico"){
   if(e.forecast===null)return reply(estimate,true);
   const option=await pick("Elige la prioridad prudente sin garantizar el pronóstico.",["verificar_agenda","medir_demanda","revisar_capacidad"],e.failed?"poca ocupación histórica de horarios sugeridos":e.n<8?"pocos datos":"proyección de demanda preliminar");
   return reply(estimate+(option==="medir_demanda"?" Preguntaría por las franjas preferidas.":option==="revisar_capacidad"?" Revisaría la capacidad antes de aceptar más citas.":" Comprueba la agenda antes de ofrecer horarios."),true);
  }
  // The goal is a planning target, never a new booking or a saved V30 goal.
  const goal=intent.goal;
  const details=requested??{goal,blocked:[1],drafts:1,channel:"",cap:null,balance:false};
  const allocation=splitGoal(data.day,details);
  if(!allocation){
   const days=7-details.blocked.length;
   if(details.cap!==null&&days*details.cap<goal)return reply("con "+days+" días y un máximo de "+details.cap+" citas al día, el límite es "+(days*details.cap)+". Para llegar a "+goal+" necesitarías ampliar el plazo o la capacidad. ¿Qué prefieres cambiar?",true);
   return reply("no pude verificar el reparto con todas las condiciones. ¿Qué días tienes disponibles?",true);
  }
  const {dates,quota}=allocation;
  const preferred=await pick("Escoge una estrategia de reserva sin descuentos, envíos ni cambios de agenda.",["preguntar_franja","invitar_consulta","revisar_cupo"],e.failed?"Horarios fijos con bajo resultado. Prioriza preferencias.":"Meta de reservas; capacidad sin confirmar.");
  const copy=preferred==="revisar_cupo"?"¿Te gustaría venir al salón? Cuéntanos qué servicio necesitas y en qué franja podrías venir. Te confirmamos después de revisar la agenda.":e.failed||preferred==="preguntar_franja"?"¿Qué día y qué horario te vendrían mejor para tu próxima visita? Escríbenos y revisamos la disponibilidad contigo.":"¿Quieres reservar tu próxima visita? Dinos qué servicio te interesa y qué día prefieres para comprobar los horarios.";
  const target=dates.map((d,i)=>dayName(d)+" "+show(d).slice(0,5)+" · "+quota[i]).join(" / ");
  const checkpoint=quota.slice(0,3).reduce((a,b)=>a+b,0);
  const progress=dates.length>3?" Al tercer día de apertura revisa si llevas "+checkpoint+" reservas nuevas.":"";
  const output="para tu meta de "+goal+" reservas nuevas en los próximos siete días, propongo este reparto en Cuba (lunes cerrado)\n"+target+
   ".\n"+e.lesson+"\nComprueba antes la capacidad de la agenda."+progress+" Al cierre compara las confirmadas con la meta de "+goal+
   "."+draftsFor(details,copy)+"\nNo envié mensajes ni cambié la agenda.";
  if(output.length>2250)throw Error("plan length");
  return reply(output,true);
 }catch{return reply("no pude validar los cortes del salón. No haré una estimación con datos incompletos.",true)}
}
