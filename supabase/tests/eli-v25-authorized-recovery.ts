import { runAuthorizedRecovery } from "../functions/_shared/eli-authorized-recovery.ts";
const ids={
 "owner": "00000000-0000-4000-8000-000000000001",
 "selected": "00000000-0000-4000-8000-000000000031",
 "alternative": "00000000-0000-4000-8000-000000000032",
 "active": "00000000-0000-4000-8000-000000000011",
 "unauthorized": "00000000-0000-4000-8000-000000000012",
 "expired": "00000000-0000-4000-8000-000000000013",
 "incompatible": "00000000-0000-4000-8000-000000000014",
 "revoked": "00000000-0000-4000-8000-000000000015",
 "notice": "8ef1b72e-e6de-4e4b-bf77-f6cd354f3837"
};
const action=Deno.args[0];
const endpoint="https://ywkqfmxtceyktovyzhbt.supabase.co/functions/v1/whatseli-v25-diagnostic-qa";
const anon="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl3a3FmbXh0Y2V5a3Rvdnl6aGJ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQyNjIwODIsImV4cCI6MjEwOTgzODA4Mn0.jHlQoSyxeVzz9cj4_xz-iMRYOA2pW9XQ9j7dOdZDhOQ";
const jwtHeader=()=>Deno.env.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN");
async function qa(operation:string,evidence?:unknown){
 const url=new URL(Deno.env.get("ACTIONS_ID_TOKEN_REQUEST_URL")!);
 if(url.protocol!=="https:")throw Error("OIDC solo por HTTPS");
 url.searchParams.set("audience","eddeli-whatseli-eli37");
 const token=await fetch(url,{headers:{Authorization:"Bearer "+jwtHeader()},signal:AbortSignal.timeout(8000)});
 if(!token.ok)throw Error("Identidad temporal de GitHub Actions: "+token.status);
 const response=await fetch(endpoint,{method:"POST",
  headers:{Authorization:"Bearer "+anon,apikey:anon,"X-ELI-CI-Proof":(await token.json()).value,"Content-Type":"application/json"},
  body:JSON.stringify({operation,evidence}),signal:AbortSignal.timeout(22000)});
 if(!response.ok)throw Error(operation+" QA HTTP "+response.status+" "+(await response.text()).slice(0,200));
 return response.json();
}
function check(ok:unknown,what:string){if(!ok)throw Error(what);}
const actor=`set request.jwt.claims = '{"sub":"${ids.owner}","app_metadata":{"v25_fixture_role":"owner"}}';`;
async function query(sql:string){
 const command=new Deno.Command("docker",{args:["exec","-i","supabase_db_eli-v25-recovery37",
  "psql","-X","-qAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"],stdin:"piped",stdout:"piped",stderr:"inherit"}).spawn();
 const writer=command.stdin.getWriter();
 await writer.write(new TextEncoder().encode(actor+"\n"+sql+"\n"));await writer.close();
 const result=await command.output();
 if(!result.success)throw Error("Consulta aislada fallida");
 return JSON.parse(new TextDecoder().decode(result.stdout).trim()||"null");
}
function uuid(id:string){
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))throw Error("Referencia inválida");
 return "'"+id+"'::uuid";
}
const execute=(incident:string,solution:string)=>query(`select private.eli_apply_authorized_recovery(${uuid(incident)},${uuid(solution)});`);
if(action==="notice"){
 const result=await qa("notice");
 check(Number.isSafeInteger(result.message),"Informe privado ausente");
 console.log(JSON.stringify({informe_whatseli:result.message,referencia:result.reference}));
}else{
 const result=await runAuthorizedRecovery(
  ()=>query("select private.eli_pending_authorized_recovery();"),
  async evidence=>{
   check(evidence.id===ids.active&&evidence.solutions.length===2,"Hay que descubrir una incidencia y dos antecedentes en memoria");
   console.log(JSON.stringify({detectada:evidence.id,causa:evidence.code,antecedentes:evidence.solutions.map(item=>item.id)}));
   return await qa("select",evidence);
  },execute);
 check(result.estado==="reencolada"&&result.solucion===ids.selected&&Number.isSafeInteger(result.tokens),"Groq no eligió el antecedente compatible y vigente");
 console.log(JSON.stringify(result));
 for(const [id,status] of [[ids.unauthorized,"sin_autorizacion"],[ids.expired,"autorizacion_caducada"],
  [ids.incompatible,"incompatible"],[ids.revoked,"sin_autorizacion"],[ids.active,"sin_incidente_activo"]]){
  const rejected=await execute(id,ids.selected);
  check(rejected.estado===status,"La decisión no debía ejecutarse: "+id+" "+rejected.estado);
  console.log(JSON.stringify({rechazado:id,motivo:rejected.estado}));
 }
 const verified=await query(`select private.eli_run_diagnostic_tasks();
 select jsonb_build_object('estado',m.diagnostic_state,'reintentos',m.diagnostic_retries,'evidencia',m.diagnostic_evidence,
  'auditoria',(select count(*) from private.eli_control_audit where request_id=m.request_id and action like 'ELI37 selección verificada:%'),
  'avisos',(select count(*) from public.whatseli_messages where user_id=m.owner_id and sender='eli' and body like '%'||m.request_id||'%'),
  'otros_avisos',(select count(*) from public.whatseli_messages where user_id<>m.owner_id),
  'rechazados_sin_cambios',(select count(*) from private.eli_admin_memory where owner_id=m.owner_id
   and request_id in (${[ids.unauthorized,ids.expired,ids.incompatible,ids.revoked].map(uuid).join(",")})
   and diagnostic_state='blocked' and diagnostic_retries=0))
 from private.eli_admin_memory m where m.owner_id=auth.uid() and m.request_id=${uuid(ids.active)};`.replace("select private.eli_run_diagnostic_tasks();","do $$ begin perform private.eli_run_diagnostic_tasks(); end $$;"));
 check(verified.estado==="verified"&&verified.reintentos===1&&verified.evidencia.probe_verified===true&&
  verified.auditoria===1&&verified.avisos===1&&verified.otros_avisos===0&&verified.rechazados_sin_cambios===4,"El diagnóstico, el registro o el aviso posterior no se verificó");
 console.log(JSON.stringify(verified));
}
