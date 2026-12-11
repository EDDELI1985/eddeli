const prefix="Ficha privada del Club";
const memberNumber=/\b(?:socia|membres[ií]a)(?:\s+(?:n[uú]mero|nro\.?))?\s*#?\s*0*([1-9]\d{0,14})\b/i;

const agendaPrefix="Agenda administrativa privada";
const appointmentId=/^confirmo (?:la )?solicitud (?:del club )?([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})[.! ]*$/i;
function normalized(text){return text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();}
function agendaQuery(text){
 const clean=normalized(text);
 if(!/\b(?:citas?|agenda|reservas?|solicitudes)\b/.test(clean)||!/\b(?:disponibilidad|ocupados|sin reserva vinculada|bandeja de importacion)\b/.test(clean))return null;
 const explicit=clean.match(/\b20\d\d-\d\d-\d\d\b/)?.[0];
 if(explicit)return {day:explicit};
 const offset=/pasado manana/.test(clean)?2:/\bmanana\b/.test(clean)?1:0;
 const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"America/Havana",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(x=>[x.type,x.value]));
 return {day:new Date(Date.UTC(+parts.year,+parts.month-1,+parts.day+offset)).toISOString().slice(0,10)};
}
async function ownerRpc(name,token,args){
 const res=await fetch("https://ywkqfmxtceyktovyzhbt.supabase.co/rest/v1/rpc/"+name,{
  method:"POST",headers:{Authorization:token,apikey:"sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf","Content-Type":"application/json"},
  body:JSON.stringify(args),signal:AbortSignal.timeout(6000)
 });
 if(!res.ok)throw Error("RPC unavailable");
 return res.json();
}
const agendaTools=[{
 id:"agenda.club.confirm",permission:"owner",effect:"write",error:agendaPrefix+": no pude verificar la confirmación.",
 select:text=>appointmentId.exec(text.trim())?.[1],
 async execute(id,token){
  const result=await ownerRpc("eli_agenda_work",token,{p_request:id});
  const failures={ocupado:"El horario ya está ocupado.",horario_pasado:"El horario ya pasó.",servicio_por_revisar:"El servicio o el precio no coincide de forma única con el catálogo.",reserva_existente_por_revisar:"Ya hay una reserva para ese teléfono y fecha; revisa la agenda.",no_encontrada:"No encontré esa solicitud."};
  if(result.estado==="confirmada"||result.estado==="ya_importada")return agendaPrefix+": reserva "+(result.estado==="confirmada"?"confirmada y verificada":"ya confirmada")+" · "+result.reserva+(result.fecha?" · "+result.fecha+" "+result.hora+" de Cuba":"")+". No se envió aviso a la clienta.";
  return agendaPrefix+": "+(failures[result.estado]||"No se pudo verificar un resultado.");
 }
},{
 id:"agenda.club.review",permission:"owner",effect:"read",error:agendaPrefix+": consulta no disponible.",
 select:agendaQuery,
 async execute(input,token){
  const data=await ownerRpc("eli_agenda_work",token,{p_day:input.day});
  const lines=data.pendientes.map(row=>"• "+row.hora+" · "+row.servicio+" · "+(row.ocupado?"horario ocupado":"sin reserva en esa hora")+" · "+row.id);
  return agendaPrefix+" · "+data.fecha+" (Cuba)\nReservas: "+data.reservas+" · Servicios realizados registrados: "+data.realizadas+
   "\nSolicitudes del Club sin reserva vinculada por ELI (hasta 8):\n"+(lines.join("\n")||"Sin resultados.")+
   "\nConsulta puntual de la agenda. Para aprobar una solicitud concreta escribe «Confirmo solicitud» seguido de su identificador.";
 }
}];

const tools=[...agendaTools,{
 id:"club.member.read",
 permission:"owner",
 effect:"read",
 select:text=>memberNumber.exec(text)?.[1],
 async execute(member,token,requestId){
  const res=await fetch("https://zhqgtbbcnycsieqzbpro.supabase.co/functions/v1/eli-club-health",{
   method:"POST",headers:{Authorization:token,"Content-Type":"application/json"},
   body:JSON.stringify({member,request_id:requestId}),signal:AbortSignal.timeout(8500)
  });
  if(!res.ok)return prefix+": consulta no disponible.";
  const result=await res.json();
  if(!result?.resultados)return prefix+": no encontré ese número de socia.";
  const lines=Object.entries(result.resultados).map(([name,value])=>name+": "+(Array.isArray(value)?(value.some(item=>item&&typeof item==="object")?value.length:value.join(", ")||"sin registros"):value??"sin datos"));
  return prefix+" · "+result.consultado+"\n"+lines.join("\n")+"\n"+result.limites;
 }
}];
export function isPrivateToolMessage(text){
 return /^(?:Dairovis, )?(?:Ficha privada del Club|Agenda administrativa privada)/.test(text)||memberNumber.test(text)||appointmentId.test(text.trim());
}
export async function runAdministrativeTool({identity,message,token,requestId}){
 for(const tool of tools){
  if(tool.permission!==identity)continue;
  const input=tool.select(message);
  if(input){
   try{return await tool.execute(input,token,requestId);}
   catch{return tool.error||prefix+": consulta no disponible.";}
  }
 }
 return null;
}

