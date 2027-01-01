import { localReport, semanticMatch, type Pick } from "./eli-owner-analysis.ts";
// Owner-only continuity. The caller supplies a JWT-scoped history reader.
// No SQL privileges, external destinations or action dispatcher in this module.
type Rpc=(name:string,args:Record<string,unknown>)=>Promise<Response>;
type Row={body:string;sender:string;created_at:string};
type Reader=()=>Promise<Row[]>;
type Turn={answer:string;audit:string};
const plain=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const tidy=(s:string)=>s.trim().replace(/^[¿¡ ]*(?:eli[, ]+)?[¿¡ ]*/i,"").replace(/[.!? ]+$/,"").trim();
const key=(s:string)=>plain(s).replace(/\s+/g," ");
const sensitive=/(?:@|https?:|www\.|gsk_|sb_secret_|eyJ[\w.-]+|(?:\d[ ().-]*){7,}|\b(?:token|clave|contraseña|password|credencial\w*|tel[eé]fono|secreto|bearer|direcci[oó]n)\b)/i;
const save=/^guarda (?:una |la )?experiencia (?:de |sobre |para )?([\p{L} ]{3,42}):\s*([\s\S]*)$/iu;
const ask=/^(?:qu[eé] (?:funcion[oó]|aprendimos)|qu[eé] fall[oó]|recuerda la experiencia) (?:en|con|de|sobre|para) (.{3,42})$/i;
const resume=/^(?:retoma|retomemos|contin[uú]a|sigamos)(?: (?:lo de|el tema de|la conversaci[oó]n (?:sobre|de)|con|sobre) (.{3,60})| donde (?:lo dejamos|quedamos))$/i;
const business=/^compara (?:opciones |alternativas )?(?:para |de )([\p{L} ]{3,42}):\s*((?:opci[oó]n )?[AB]\b[\s\S]+)$/iu;
const lesson=/^Experiencia \[([a-z ]{3,42})\] (fall[oó]|funcion[oó]): (.{3,440})$/i;
const privateStart=/^(?:Dairovis, )?(?:En tus mensajes sobre |Fuentes públicas · |No pude contrastar |Balance de reservas\n|según tu historial|según tu experiencia|guardé el resultado|con los datos que diste|no encontré una conversación|no pude consultar el historial|no encontré resultados guardados)/i;
const stress=/^(?:y )?si (?:vendo|vendemos) (?:un )?(\d{1,2})\s*% menos$/i;
const tools=(s:string)=>save.test(s)||ask.test(s)||resume.test(s)||business.test(s)||stress.test(s);
export const continuityMessage=(s:string)=>localReport(s)||privateStart.test(s)||tools(tidy(s))||lesson.test(s);
const guided=(answer:string,audit="memoria:respondida"):Turn=>({answer,audit});
const example="Para comparar, dime el volumen, el precio y los costos de cada opción en CUP. Por ejemplo, «Compara para promoción: A 10 ventas a 500 CUP, costo unitario 200, gastos fijos 600; B 8 ventas a 600 CUP, costo unitario 250, gastos fijos 300».";
const record=(r:any)=>r?.kind==="note"&&!r.archived_at&&!r.completed_at&&typeof r.note==="string"?r.note.match(lesson):null;
const day=(stamp:string)=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Havana",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(stamp));
const label=(stamp:string)=>day(stamp).split("-").reverse().join("/");
const okTopic=(s:string)=>/^[a-z ]{3,42}$/.test(key(s))&&!sensitive.test(s)&&key(s).replaceAll(" ","").length>=3;

async function learn(topic:string,details:string,rid:string,rpc:Rpc){
 const result=details.trim().match(/^(fall[oó]|funcion[oó])(?:\s*[:,]\s*|\s+)(.{3,440})$/i);
 if(!okTopic(topic)||!result||sensitive.test(details)||/[<>]/.test(details))
  return guided("Indica el tema y el resultado sin datos personales. Por ejemplo, «Guarda experiencia de promoción: funcionó ofrecer dos horarios».","memoria:error");
 const note="Experiencia ["+key(topic)+"] "+(plain(result[1])==="fallo"?"falló":"funcionó")+": "+result[2].trim();
 const res=await rpc("eli_memory_save",{p_request:rid,p_note:note});
 if(!res.ok||await res.json()!==true)return guided("No pude comprobar el guardado.","memoria:error");
 const recent=await readLessons(topic,rpc);
 if(!recent?.some(row=>row.id===rid&&row.note===note))return guided("No pude comprobar el guardado. Revisa tus recuerdos antes de repetirlo.","memoria:error");
 return guided("guardé el resultado que me contaste sobre "+topic.trim()+". Lo tendré en cuenta al comparar opciones para ese tema.");
}
async function readLessons(topic:string,rpc:Rpc){
 if(!okTopic(topic))return [];
 const res=await rpc("eli_memory_manage",{p_action:"match",p_id:null,p_text:"experiencia "+key(topic)});
 if(!res.ok)throw Error("memory");
 const rows=await res.json();
 if(!Array.isArray(rows))throw Error("memory");
 return rows.filter(row=>{const m=record(row);return m&&m[1]===key(topic)&&!sensitive.test(m[3])&&!/[<>]/.test(m[3])}).slice(0,2);
}
function lessonText(rows:any[]){
 const seen=new Set<string>(),lines:string[]=[];
 for(const row of rows){
  const [, ,outcome,detail]=record(row)!;
  if(seen.has(key(detail)))continue;
  seen.add(key(detail));
  const worked=plain(outcome)==="funciono";
  lines.push((worked?"te funcionó":"te falló")+" «"+detail+"»");
 }
 return lines.length?"Según tu experiencia, "+lines.join(" y ")+".":"";
}
type Option={name:string;units:number;price:number;cost:number;fixed:number};
const cents=(s:string)=>Math.round(Number(s.replace(",","."))*100);
function parseOption(input:string):Option|null{
 const m=plain(input).match(/^(?:opcion )?([ab])\s*[:\-]?\s*(\d{1,5}) (?:ventas|servicios|unidades|citas) a (\d{1,7}(?:[.,]\d{1,2})?)(?: cup)?\s*,\s*cost[oe](?: unitario| por unidad)?\s*:?\s*(\d{1,7}(?:[.,]\d{1,2})?)(?: cup)?\s*,\s*(?:gastos|costos|costes) fijos\s*:?\s*(\d{1,7}(?:[.,]\d{1,2})?)(?: cup)?$/);
 if(!m||Number(m[2])<1||cents(m[3])<=0)return null;
 return {name:m[1].toUpperCase(),units:Number(m[2]),price:cents(m[3]),cost:cents(m[4]),fixed:cents(m[5])};
}
const money=(n:number)=>(n/100).toLocaleString("es-ES",{maximumFractionDigits:2})+" CUP";
export function compareOptions(raw:string,drop=0){
 const parts=raw.split(/\s*(?:;|\n+|\s+y\s+(?=(?:opci[oó]n )?[AB]\b))\s*/i);
 if(parts.length!==2||!Number.isInteger(drop)||drop<0||drop>99)return null;
 const a=parseOption(parts[0]),b=parseOption(parts[1]);
 if(!a||!b||a.name===b.name)return null;
 const evaluate=(item:Option,pct:number)=>{
  const units=Math.floor(item.units*(100-pct)/100);
  const margin=item.price-item.cost;
  const profit=margin*units-item.fixed;
  const threshold=margin>0?Math.ceil(item.fixed/margin):null;
  return {...item,units,profit,threshold,margin};
 };
 const rank=(pct:number)=>[evaluate(a,pct),evaluate(b,pct)].sort((x,y)=>y.profit-x.profit);
 const [first,second]=rank(drop);
 const gap=first.profit-second.profit;
 const choice=first.profit<=0?"ninguna genera ganancia. Revisaría el precio o los costos antes de elegir.":
  !gap?"ambas dejan la misma ganancia. Compararía tiempo de trabajo y demanda antes de elegir.":
  "elegiría "+first.name+" si buscas más ganancia. Supera a "+second.name+" por "+money(gap)+".";
 const lines=["con los datos que diste, "+choice];
 if(drop)lines.push("Escenario con "+drop+" % menos ventas, redondeadas hacia abajo.");
 for(const r of [first,second]){
  const threshold=r.margin<=0?"Cada venta deja margen nulo o negativo.":r.threshold===0?"Sin gastos fijos.":
   "Para cubrir costos necesita "+r.threshold+(r.threshold===1?" venta.":" ventas.");
  lines.push(r.name+" · "+r.units+" ventas × "+money(r.margin)+" de margen − "+money(r.fixed)+" fijos = "+money(r.profit)+". "+threshold);
 }
 if(!drop){
  const [x,y]=rank(20);
  lines.push("Si vendes un 20 % menos, redondeando hacia abajo, "+x.name+" dejaría "+money(x.profit)+" y "+y.name+" dejaría "+money(y.profit)+"."+
   (x.profit<=0?" Ninguna daría ganancia.":gap&&x.profit!==y.profit&&x.name!==first.name?" La elección cambia a "+x.name+".":""));
 }
 return lines.join("\n");
}
async function decision(match:RegExpMatchArray,rpc:Rpc,drop=0){
 const answer=compareOptions(match[2],drop);
 if(!answer)return guided(example,"razonamiento:sin_evidencia");
 try{
  const rows=await readLessons(match[1],rpc);
  const context=lessonText(rows);
  const worked=context.includes("te funcionó"), failed=context.includes("te falló");
  const advice=worked&&failed?"Probaría primero lo que funcionó, a pequeña escala. Evitaría repetir lo que falló sin cambiar las condiciones.":
   worked?"Probaría de nuevo lo que funcionó con un grupo pequeño y mediría la ganancia real.":
   "Antes de repetir lo que falló, cambiaría una sola condición y mediría el resultado.";
  return guided(answer+(context?"\n"+context+" "+advice:""),"razonamiento:verificada");
 }catch{return guided(answer+"\nNo pude consultar tus experiencias previas.","razonamiento:parcial")}
}
export function eligible(row:Row,now:number){
 const stamp=Date.parse(row.created_at),body=row.body;
 return row.sender==="user"&&stamp<=now+1000&&now-stamp<=90*86400000&&typeof body==="string"&&
 body.length>=8&&!sensitive.test(body)&&!/[<>]/.test(body)&&
 !/^(?:recuerda|anota|guarda|corrige|elimina|completa|actualiza|crea una tarea|confirma|confirmo|solo para|correccion permanente|lista mis|mis tareas|publica|ejecuta|envia|restablece|autoriza|repara)\b/.test(plain(tidy(body)))&&
 (!continuityMessage(body)||business.test(tidy(body)));
}
async function previousTopic(rows:Row[],back:RegExpMatchArray,now:number,pick?:Pick){
 const topic=key(back[1]||"");
 if(topic==="ayer"||topic==="anteayer"){
  const target=new Date(Date.parse(day(new Date(now).toISOString()))-(topic==="ayer"?1:2)*86400000).toISOString().slice(0,10);
  return rows.find(row=>eligible(row,now)&&day(row.created_at)===target);
 }
 const terms=topic.split(" ").filter(w=>w.length>=3&&!/^(?:los|las|del|con|para|una|por)$/.test(w));
 if(topic&&!terms.length)return;
 const pool=rows.filter(row=>eligible(row,now));
 const exact=pool.find(row=>terms.every(w=>key(row.body).split(/[^a-z0-9]+/).includes(w)));
 if(exact||!topic||!pick)return exact;
 const index=await semanticMatch(topic,pool.map(row=>row.body),pick);
 return index<0?undefined:pool[index];
}
export async function continuity(identity:string,message:string,rid:string,rpc:Rpc,history:Reader,now=Date.now(),pick?:Pick):Promise<Turn|null>{
 if(identity!=="owner")return null;
 const s=tidy(message),log=s.match(save),read=s.match(ask),back=s.match(resume),compare=s.match(business),less=s.match(stress);
 if(!log&&!read&&!back&&!compare&&!less)return null;
 try{
  if(log)return await learn(log[1],log[2],rid,rpc);
  if(read)return guided(lessonText(await readLessons(read[1],rpc))||"no encontré resultados guardados para ese tema.");
  if(compare)return await decision(compare,rpc);
  const rows=await history();
  if(less){
   const anchor=rows.findIndex(row=>!stress.test(tidy(row.body)));
   const recent=rows[anchor], age=now-Date.parse(recent?.created_at||"");
   const resumed=recent&&tidy(recent.body).match(resume);
   const source=resumed?await previousTopic(rows.slice(anchor+1),resumed,now,pick):recent;
   const match=source&&tidy(source.body).match(business);
   if(!match||!eligible(source,now)||!(age>=-1000&&age<1800000)||anchor>3)
    return guided("¿Qué dos opciones quieres comparar con menos ventas?","razonamiento:sin_evidencia");
   const result=await decision(match,rpc,Number(less[1]));
   if(resumed)result.answer="según tu historial del "+label(source.created_at)+" en Cuba, "+result.answer;
   return result;
  }
  const found=await previousTopic(rows,back!,now,pick);
  if(!found)return guided("no encontré una conversación visible sobre ese tema entre los últimos 250 mensajes de hasta 90 días. ¿Recuerdas otra palabra?");
  return await summary(found,rpc);
 }catch{return guided(log?"No pude verificar que se guardara la experiencia.":"no pude consultar el historial privado. Inténtalo más tarde.","memoria:error")}
}
async function summary(row:Row,rpc:Rpc){
 const body=tidy(row.body),match=body.match(business);
 const date=label(row.created_at);
 const intro="según tu historial del "+date+" en Cuba, ";
 if(match&&compareOptions(match[2])){
  const result=await decision(match,rpc);
  return guided(intro+"comparábamos opciones para "+match[1]+". Si siguen vigentes los datos de entonces, "+result.answer,"memoria:respondida");
 }
 return guided(intro+"me dijiste «"+body.replace(/\s+/g," ").slice(0,230)+(body.length>230?"…":"")+"». ¿Qué cambió desde entonces?");
}

// Unitless exercises must stay unitless. Do not silently convert prices.
export function groundedAmounts(question:string,reply:string){
 const marker=/[€$£]|\b(?:eur|euros?|cup|usd|d[oó]lares?|pesos?|gbp|mxn|cop|mlc|monedas?|divisas?)\b/i;
 if(marker.test(question)||!marker.test(reply))return reply;
 const stripped=reply.replace(/(\d)[ \u00a0\u202f]*(?:[€$£]|\b(?:eur|euros?|cup|usd|d[oó]lares?|pesos?|gbp|mxn|cop|mlc)\b)/gi,"$1")
  .replace(/[€$£][ \u00a0\u202f]*(?=\d)/g,"");
 return marker.test(stripped)?"¿En qué moneda están expresados los importes? Necesito confirmar la unidad para compararlos.":stripped;
}
