// Candidate only. Model responses never become operations or instructions to the server.
export const large = "openai/gpt-oss-120b";
export const small = "openai/gpt-oss-20b";
export const incomplete = "La respuesta quedó incompleta. Puedo dividir el problema en partes.";
export const webMiss = "No pude verificar la fuente con el buscador.";
export const mathMiss = "No pude confirmar el cálculo con Python.";
type History = {sender:string; body:string; created_at?:string}[];
type Tool = {name?:string; type?:string; output?:string; code_results?:{text?:string}[];search_results?:{results?:{url?:string;content?:string;snippet?:string;text?:string}[]}};
type Choice = {finish_reason?:string; message?:{content?:string; executed_tools?:Tool[]; tool_calls?:unknown[]}};
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const privateData=/[@#]|https?:|www\.|(?:\d[ ().-]*){7,}|gsk_|sk-|sb_secret_|eyJ[\w.-]+|\b(?:clave|password|contrase[nñ]a|credencial\w*|token|secreto|bearer|tel[eé]fono|correo|direcci[oó]n|client[ae]s?|pacientes?|reserva[s]?|agenda|privad[ao]s?|mi|mis|nuestro|nuestra|whatseli|eddeli|elianne|dairovis|siboriad)\b/i;

// Read only recent server-authored feedback from the owner's already scoped chat.
// A missing timestamp, new session without history or malformed status grants nothing.
export function recentFailure(history:History, marker:string, now=Date.now()){
 return history.slice(-8).some(row=>{
  const age=now-Date.parse(row.created_at||"");
  return row.sender==="eli"&&age>=0&&age<300000&&row.body.startsWith("Dairovis, "+marker);
 });
}
// Distinguish self-contained constraint problems from requests about live schedules.
export function isConstraintProblem(msg:string){
 const text=normalize(msg);
 if(/\b(?:mis?|nuestr[ao]s?|hoy|manana|ayer|actuales?|reales?|agenda|salon|club|eddeli|whatseli|academia|ingresos|monitor|client[ae]s?|servicios?|precios?|emplead[oa]s?)\b/.test(text))return false;
 const hypothetical=/\b(?:problema de logica|ejercicio|supongamos|hipotetic[oa]|fictici[oa]|permutaciones|subconjuntos|combinaciones|restricciones|ordenes validos)\b/.test(text);
 const constrained=/\b(?:antes|despues|imposible|cumplen|maximiza|minimiza|sin solapamientos|distint[oa]s?|compatible[s]?)\b/.test(text);
 return hypothetical&&constrained;
}
export function brainBudget(msg:string, base:{effort:string;tokens:number}, history:History){
 const complex=base.effort==="medium"||isConstraintProblem(msg)||/\b(?:razona|deduce|optimiza\w*|restricciones|escenarios|incompatib\w*|demuestra|enumera|estrategia|planifica|combinaciones|maximiza|minimiza|resuelve|ordene?s? validos|subconjuntos)\b/.test(normalize(msg));
 return complex?{model:large,effort:"medium",tokens:recentFailure(history,incomplete)?2600:2048}
   :{model:small,...base};
}
export function safeTopic(topic:string){
 return topic.length<=160&&!privateData.test(topic)&&/^[\p{L}\p{M}\d ,.'¿?¡!()\-]+$/u.test(topic);
}
const operations:Record<string,string>={suma:"sum",total:"sum",media:"mean",promedio:"mean",mediana:"median",minimo:"min",maximo:"max",cantidad:"count",poblacional:"pstdev",muestral:"stdev"};
// Only structured numbers and allowed operation names leave this boundary. No user code.
export function dataset(message:string){
 const sentence=normalize(message).trim().replace(/[?.!]$/,"");
 if(/\b(?:contrasena|secreto|clientes?|telefono|correo|dni|tarjeta|clave|identidad|direccion|cuenta|codigo|id)\b/.test(sentence))return null;
 const parsed=sentence.match(/^([a-z ,¿]+?)(?::\s*|\s+(?:de\s+|entre\s+)?)([+\-]?\d[\d.,;+\-\s]*(?:\s+y\s+[+\-]?\d+(?:[.,]\d+)?)?)$/);
 if(!parsed)return null;
 if(!sentence.includes(":")&&!/^(?:¿?(?:eli[, ]+)?(?:cuanto (?:da|es|suman?)|cual es|saca\w*|dime|hall\w*|calcul\w*|suma|promedio|media|mediana|analiza|obten|total|python)\b)/.test(sentence))return null;
 if(!sentence.includes(":")&&/\b(?:reservas|citas|ventas|ingresos|pagos|saldo|dias|semanas|horas|turnos)\b/.test(parsed[1]))return null;
 const head=parsed[1].replace(/\bdesviacion estandar (poblacional|muestral)\b/g,(_,t)=>t==="muestral"?"muestral":"poblacional");
 const tail=parsed[2].replace(/\s+y\s+/g,parsed[2].includes(";")?"; ":" ");
 const m=[parsed[0],head,tail];
 if(!/\b(?:python|calcula\w*|analiza|estadisticas|datos|promedio|mediana|suma|media|poblacional|muestral)\b/.test(head))return null;
 if(/\b(?:desviacion|varianza|moda|percentil\w*|rango|producto|diferencia|ponderad\w*|porcentaje|multiplica\w*|divide|geometrica|excluy\w*|omite\w*|grafic\w*|explica\w*|redonde\w*)\b/.test(head))return null;
 if(/\b(?:excepto|sin|excluye|menos|ignora|solo|quita|resta|elimina|clientes|telefono|clave|cuenta|identificacion|codigo|correo)\b/.test(m[1]))return null;
 const ops=[...new Set(m[1].split(/[^a-z]+/).map(x=>Object.hasOwn(operations,x)?operations[x]:null).filter((x):x is string=>!!x))];
 const raw=m[2].trim();
 // A semicolon separates values with a decimal comma. Never split the decimals.
 const parts=raw.includes(";")?raw.split(/\s*;\s*/).map(x=>x.replace(",",".")):raw.split(/\s*,\s*|\s+/);
 if(!ops.length||parts.length<2||parts.length>80||parts.some(x=>!/^[-+]?\d{1,6}(?:\.\d{1,4})?$/.test(x)))return null;
 if(!/\bpython\b/.test(m[1])&&parts.length<5&&ops.length<2)return null;
 return {ops,values:parts.map(Number)};
}
export type Data=NonNullable<ReturnType<typeof dataset>>;
// Accept only a complete numeric record in the execution trace, never prose
// or numbers from the assistant's final message. Do not execute provider text.
function numericRecord(raw:string, ops:string[]){
 const value=raw.trim();
 const number=/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
 if(ops.length===1&&number.test(value))return {[ops[0]]:Number(value)};
 if(!value.startsWith("{")||!value.endsWith("}"))return null;
 const fields=value.slice(1,-1).split(",");
 if(fields.length!==ops.length)return null;
 const result:Record<string,number>=Object.create(null);
 for(const field of fields){
  const pair=field.trim().match(/^(["'])([a-z]+)\1\s*:\s*(\S+)$/);
  if(!pair||!ops.includes(pair[2])||Object.hasOwn(result,pair[2])||!number.test(pair[3]))return null;
  result[pair[2]]=Number(pair[3]);
 }
 return result;
}
function statistics(data:Data){
 const xs=[...data.values].sort((a,b)=>a-b), n=xs.length;
 const sum=xs.reduce((s,x)=>s+x,0);
 const squares=xs.reduce((v,x)=>v+(x-sum/n)**2,0);
 const expected:Record<string,number>={pstdev:Math.sqrt(squares/n),stdev:Math.sqrt(squares/(n-1)),sum,mean:sum/n,count:n,min:xs[0],max:xs[n-1],median:(xs[Math.floor(n/2)]+xs[Math.floor((n-1)/2)])/2};
 const labels:Record<string,string>={pstdev:"Desviación estándar poblacional",stdev:"Desviación estándar muestral",sum:"Suma",mean:"Media",count:"Cantidad",min:"Mínimo",max:"Máximo",median:"Mediana"};
 return {expected,labels,n};
}
export function localStats(data:Data){
 const {expected,labels,n}=statistics(data);
 if(!data.ops.every(op=>Number.isFinite(expected[op])))return null;
 return "Cálculo local sobre "+n+" valores\n"+data.ops.map(op=>labels[op]+" = "+expected[op].toLocaleString("es-ES",{maximumFractionDigits:8})).join("\n");
}
export function checkedPython(choice:Choice, data:Data){
 const tools=choice.message?.executed_tools;
 if(choice.finish_reason!=="stop"||!Array.isArray(tools)||choice.message?.tool_calls?.length)return null;
 const run=tools.filter(t=>t?.name==="python"||t?.type==="code_interpreter").at(-1);
 const output=run?.output||run?.code_results?.at(-1)?.text;
 if(typeof output!=="string"||output.length>800)return null;
 const {expected,labels,n}=statistics(data);
 try{
  const result=numericRecord(output,data.ops);
  if(!result||!data.ops.every(op=>Number.isFinite(result[op])&&Math.abs(expected[op]-result[op])<1e-7))return null;
  return "Python · "+n+" valores comprobados\n"+data.ops.map(op=>labels[op]+" = "+expected[op].toLocaleString("es-ES",{maximumFractionDigits:8})).join("\n");
 }catch{return null;}
}

function sourceUrl(value:unknown){
 if(typeof value!=="string"||value.length>400)return null;
 try{
  if(/%(?:0d|0a)|[?&](?:key|token|password|signature|secret)=/i.test(value))return null;
  const u=new URL(value.replace(/(?:【[^】]*】)+$/u,""));
  if(u.protocol!=="https:"||u.username||u.password||u.port||!/^([a-z\d-]+\.)+[a-z]{2,}$/i.test(u.hostname)
    ||/\.(?:local|internal|localhost|test|invalid)$/.test(u.hostname)||/[<>\s\\]/.test(value))return null;
  u.hash="";return u.href;
 }catch{return null;}
}
const flat=(x:string)=>x.replace(/L\d+:/g," ").replace(/\s+/g," ").trim();
export function observedSources(choice:Choice){
 const tools=choice.message?.executed_tools;
 if(choice.finish_reason!=="stop"||!Array.isArray(tools)||choice.message?.tool_calls?.length||
   !tools.some(t=>t?.name==="browser.search"||t?.type==="browser_search"))return null;
 const sources=new Map<string,string>();
 for(const t of tools.slice(0,24)){
  if(typeof t?.output==="string"&&t.name==="browser.open"){
   const body=t.output.replace(/URL:\s*\nL\d+:\s*/,"URL: ");
   const u=sourceUrl(body.match(/^(?:L0:\s*)?(?:L1:\s*)?URL:\s*(https:\/\/\S+)/)?.[1]);
   if(u)sources.set(u,flat(body.slice(0,80000).replace(/^.*?URL:\s*https:\/\/\S+/,"")));
  }
  if(t?.name==="browser.search"&&Array.isArray(t.search_results?.results)){
   for(const hit of t.search_results.results.slice(0,12)){
    const u=sourceUrl(hit?.url), excerpt=hit?.content||hit?.snippet||hit?.text;
    if(u&&typeof excerpt==="string"&&!sources.has(u))sources.set(u,flat(excerpt.slice(0,4000)));
   }
  }
 }
 return sources;
}
export function checkedWeb(choice:Choice){
 const sources=observedSources(choice);
 if(!sources)return null;
 // Groq may append reference labels to the text or the URL. Only use
 // a literal extract that occurs under that same URL in the execution trace.
 const content=choice.message?.content;
 if(typeof content!=="string"||content.length>1000)return null;
 const lines=content.replace(/【[^】]*】/gu,"").trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length!==2)return null;
 const u=sourceUrl(lines[1]),quote=flat(lines[0].replace(/^["“]|["”]$/g,""));
 if(!u||quote.length<10||quote.length>180||quote.split(" ").length>20||
    /[<>\u0000-\u001f]|https?:|www\.|\]\(|@|gsk_|sb_secret_/i.test(quote)||!sources.get(u)?.includes(quote))return null;
 return "Extractos comprobados · "+new Date().toISOString().slice(0,10)+"\n“"+quote+"”\n"+u;
}
