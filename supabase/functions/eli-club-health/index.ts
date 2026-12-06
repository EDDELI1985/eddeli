const endpoint="https://ywkqfmxtceyktovyzhbt.supabase.co/rest/v1/rpc/eli_daily_report_settings";
Deno.serve(async req=>{
 const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
 if(req.method!=="POST")return reply({error:"Método inválido"},405);
 const authorization=req.headers.get("authorization");
 if(!authorization?.startsWith("Bearer "))return reply({error:"Sesión requerida"},401);
 try{
  const verified=await fetch(endpoint,{method:"POST",headers:{authorization,apikey:"sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf","Content-Type":"application/json"},body:"{}",signal:AbortSignal.timeout(3500)});
  if(!verified.ok)return reply({error:"Acceso administrativo requerido"},403);
  const raw=await req.text();
  const input=raw?JSON.parse(raw):{};
  const member=input.member;
  if(member!==undefined&&!/^[1-9][0-9]{0,14}$/.test(String(member)))return reply({error:"Número no válido"},400);
  const requestId=input.request_id;
  if(member!==undefined&&!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(String(requestId)))return reply({error:"Identificador de consulta no válido"},400);
  const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const secret=legacy||JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
  const base=Deno.env.get("SUPABASE_URL");
  if(!base||!secret)return reply({error:"Diagnóstico no configurado"},503);
  const headers={apikey:secret,"Content-Type":"application/json"};
  if(legacy)headers.Authorization="Bearer "+legacy;
  const result=await fetch(base+"/rest/v1/rpc/"+(member===undefined?"eli_club_health_snapshot":"eli_club_member_audited"),{method:"POST",headers,body:JSON.stringify(member===undefined?{}:{p_member:member,p_request:requestId}),signal:AbortSignal.timeout(4500)});
  if(!result.ok)return reply({error:"Diagnóstico no disponible"},503);
  return reply(await result.json());
 }catch{return reply({error:"Diagnóstico no disponible"},503);}
});