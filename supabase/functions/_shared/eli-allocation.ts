// A bounded verifier for small, discrete allocation exercises. Never evaluate
// model-authored expressions or infer extra capacity from the real calendar.
import {activeConversation} from "./eli-dialogue.ts";
type Row={sender:string;body:string;created_at?:string};
type Item={name:string;minutes:number;units:number;profit:number};
type Problem={time:number;units:number;unit:string;currency:string;minimum:number;items:Item[]};
const plain=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim().replace(/^[¿¡ ]+|[.!? ]+$/g,"");
const capacity=/^(?:(\d{1,4}) (minutos?|min|horas?|h)(?: y )?)?(?:(\d{1,4}) (kits?|piezas?|paquetes?|unidad(?:es)?|frascos?|cajas?|fichas?|bonos?|material(?:es)?|lotes?))?$/;
const singular=(s:string)=>s.replace(/^(material|unidad)es$/,"$1").replace(/s$/,"");
function limits(s:string){
 const m=s.match(capacity);
 if(!m||(!m[1]&&!m[3])||s.endsWith(" y")||m[1]&&m[3]&&!s.includes(" y "))return null;
 return {time:m[1]===undefined?undefined:Number(m[1])*(m[2].startsWith("h")?60:1),
  units:m[3]===undefined?undefined:Number(m[3]),unit:m[4]?singular(m[4]):""};
}
function parse(q:string):Problem|null{
 const lines=plain(q).split(/\s*[.;?]\s*|\s*¿\s*/).filter(Boolean);
 const header=lines.shift()?.match(/^(?:(?:(?:en|para) un[a]? [a-z]+ (?:fictici[oa]|hipotetic[oa]|imaginari[oa])|(?:caso|ejercicio|ejemplo) (?:ficticio|hipotetico|inventado)|supongamos que|imagina que)[,:]? )?(?:tengo|tenemos|hay|dispongo de|contamos con|cuento con) (.+)$/);
 const cap=header&&limits(header[1]);
 if(!cap||cap.time===undefined||cap.units===undefined)return null;
 const goal=lines.pop();
 if(!goal||!/^(?:(?:que|cual es la) (?:combinacion|mezcla)(?: de [a-z]+)? (?:deja|da|genera|logra|maximiza) (?:la |el |mas )?(?:mayor |maxim[oa] )?(?:ganancia|beneficio|utilidad)|(?:maximiza|optimiza) (?:la |el )?(?:ganancia|beneficio|utilidad))(?: y cuanto (?:sobra|queda)(?: de cada recurso)?)?$/.test(goal))return null;
 if(!/\b(?:mayor|maximiza|maxim[oa]|mas|optimiza)\b/.test(goal))return null;
 let minimum=0;
 const need=lines.at(-1)?.match(/^(?:(?:debo|hay que|tengo que|necesito)(?: hacer| producir| incluir| vender)? )?(?:al menos|minimo|como minimo) (uno|una|[1-9]\d?) de cada(?: tipo| servicio| producto| opcion)?$/);
 if(need){minimum=Number(need[1])||1;lines.pop()}
 if(lines.length<2||lines.length>4)return null;
 const items:Item[]=[];
 let currency="";
 for(const line of lines){
  const m=line.match(/^(?:cada |el |la )?(?:(?:servicio|producto|opcion|tipo|modelo|tratamiento|paquete) )?([a-z][a-z0-9]{0,20})[:,]? (?:(?:tarda|requiere|dura|consume|usa|lleva) )?(\d{1,4}) (?:minutos?|min),? (?:y )?(?:(?:usa|consume|requiere|lleva|gasta) )?(\d{1,4}) ([a-z]+),? (?:y )?(?:(?:deja|aporta|produce|genera|rinde|gana) )?(\d{1,6}) (cup|euros?|eur|usd|pesos?)(?: de (?:ganancia|beneficio|utilidad))?$/);
  if(!m||!/^(?:kits?|piezas?|paquetes?|unidad(?:es)?|frascos?|cajas?|fichas?|bonos?|material(?:es)?|lotes?)$/.test(m[4])||!Number(m[2])||!Number(m[3])||singular(m[4])!==cap.unit||currency&&currency!==m[6]||items.some(x=>x.name===m[1]))return null;
  currency=m[6];
  items.push({name:m[1],minutes:Number(m[2]),units:Number(m[3]),profit:Number(m[5])});
 }
 return {time:cap.time,units:cap.units,unit:cap.unit,currency:currency.toUpperCase(),minimum,items};
}
function solve(p:Problem){
 const {items,minimum,time,units,currency,unit}=p;
 const floor=(field:"minutes"|"units")=>items.reduce((n,x)=>n+minimum*x[field],0);
 const label=(n:number)=>n+" "+unit+(n===1?"":unit==="unidad"||unit==="material"?"es":"s");
 const minutes=(n:number)=>n+(n===1?" minuto":" minutos");
 if(floor("minutes")>time||floor("units")>units)
  return "con esos límites no hay una combinación viable. El mínimo exige "+minutes(floor("minutes"))+" y "+label(floor("units"))+".";
 const bounds=items.map(x=>Math.min(Math.floor(time/x.minutes),Math.floor(units/x.units)));
 if(bounds.reduce((n,b)=>n*(b-minimum+1),1)>60000)return null;
 const mix:number[]=[];
 let best=-1,winning:number[]=[],leftTime=0,leftUnits=0,ties=0,feasible=0;
 function visit(i:number,t:number,u:number,value:number){
  if(i===items.length){
   feasible++;
   if(value>best){best=value;winning=mix.slice();leftTime=t;leftUnits=u;ties=1}
   else if(value===best)ties++;
   return;
  }
  const x=items[i],max=Math.min(Math.floor(t/x.minutes),Math.floor(u/x.units));
  for(let n=minimum;n<=max;n++){
   mix[i]=n;
   visit(i+1,t-n*x.minutes,u-n*x.units,value+n*x.profit);
  }
 }
 visit(0,time,units,0);
 const choice=items.map((x,i)=>winning[i]+" de "+x.name.toUpperCase()).join(" + ");
 const eq=items.map((x,i)=>winning[i]+" × "+x.profit).join(" + ");
 return "la ganancia máxima es de "+best+" "+currency+" con "+choice+".\n"+eq+" = "+best+" "+currency+". Usas "+(time-leftTime)+" de "+minutes(time)+" y "+(units-leftUnits)+" de "+label(units)+". Te quedan "+minutes(leftTime)+" y "+label(leftUnits)+".\n"+
  (feasible===1?"Solo hay una combinación viable.":"Comparé "+feasible+" combinaciones viables."+(ties>1?" Hay "+ties+" empatadas en el máximo.":""));
}
function revision(q:string){
 const m=plain(q).match(/^(?:y |ahora )?si (?:solo )?(?:tuviera|tuvieramos|tengo|dispusiera de|dispongo de|hubiera|hay|cuento con) (.+)$/);
 return m?limits(m[1]):null;
}
export function reviseAllocation(q:string){return !!revision(q)}
export function allocation(q:string,history:Row[]=[],now=Date.now()){
 const fresh=parse(q);
 if(fresh)return solve(fresh);
 if(!revision(q))return null;
 const rows=activeConversation(history,now);
 // Recompute each previous answer before carrying any constraints forward.
 // Never infer a problem from an assistant message, a gap or another topic.
 const pending=[q],answers:string[]=[];
 while(rows.length>=2){
  const reply=rows.pop()!,source=rows.pop()!;
  if(reply.sender!=="eli"||source.sender!=="user")return null;
  answers.unshift(reply.body);
  if(revision(source.body)){pending.unshift(source.body);continue}
  const p=parse(source.body);
  if(!p)return null;
  for(let i=0;i<pending.length;i++){
   const prior=solve(p),change=revision(pending[i]);
   if(!prior||answers[i]!=="Dairovis, "+prior||!change||change.unit&&change.unit!==p.unit)return null;
   p.time=change.time??p.time;p.units=change.units??p.units;
  }
  return solve(p);
 }
 return null;
}
