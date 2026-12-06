const prefix="Ficha privada del Club";
const memberNumber=/\b(?:socia|membres[ií]a)(?:\s+(?:n[uú]mero|nro\.?))?\s*#?\s*0*([1-9]\d{0,14})\b/i;
const tools=[{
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
 return /^(?:Dairovis, )?Ficha privada del Club/.test(text)||memberNumber.test(text);
}
export async function runAdministrativeTool({identity,message,token,requestId}){
 for(const tool of tools){
  if(tool.permission!==identity)continue;
  const input=tool.select(message);
  if(input){
   try{return await tool.execute(input,token,requestId);}
   catch{return prefix+": consulta no disponible.";}
  }
 }
 return null;
}
