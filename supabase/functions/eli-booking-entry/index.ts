// Dedicated public entry. Only the Club attests booking details. No user JWT accepted.
const origin=Deno.env.get("ELI_CITA_ORIGIN")||"https://eddeli1985.github.io";
const club=Deno.env.get("ELI_CITA_CLUB")||"https://zhqgtbbcnycsieqzbpro.supabase.co";
const key=Deno.env.get("ELI_CITA_CLUB_ANON")||"sb_publishable_d3KzzBG8sXIz_p9YJ1jR4A_2x6xbKJb";
const headers={"access-control-allow-origin":origin,"access-control-allow-headers":"apikey,content-type",
 "access-control-allow-methods":"POST, OPTIONS","cache-control":"no-store"};
async function rpc(base:string,token:string,name:string,data:unknown){
 const r=await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",redirect:"error",signal:AbortSignal.timeout(4500),
  headers:{"Content-Type":"application/json",apikey:token,...(token.startsWith("eyJ")?{Authorization:"Bearer "+token}:{})},
  body:JSON.stringify(data)});
 if(!r.ok)throw Error("Unavailable");
 return r.json();
}
Deno.serve(async req=>{
 const deny=()=>Response.json(false,{status:403,headers});
 if(req.headers.get("origin")!==origin||req.headers.has("authorization"))return deny();
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST"||!req.headers.get("content-type")?.startsWith("application/json"))return deny();
 try {
  const reader=req.body!.getReader();
  let body="";
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if(body.length+value.length>150){void reader.cancel();return deny()}
   body+=new TextDecoder().decode(value);
  }
  const {secret}=JSON.parse(body);
  if(typeof secret!=="string"||!/^[a-f0-9]{64}$/.test(secret))return deny();
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("cita:"+secret));
  const p_ticket=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
  const doc=await rpc(club,key,"club_eli_chat_context",{p_ticket});
  if(!doc?.booking||!["club","carnet"].includes(doc.source))return deny();
  const role=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
  if(!role)return deny();
  const ok=await rpc(Deno.env.get("SUPABASE_URL")!,role,"eli_cita_bridge",{secret,doc});
  if(ok===true)return Response.json(true,{headers});
 }catch{ /* no request details in logs */ }
 return deny();
});
