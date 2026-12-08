const base=Deno.env.get("API_URL"), anon=Deno.env.get("ANON_KEY"), service=Deno.env.get("SERVICE_ROLE_KEY");
if(new URL(base).hostname!=="127.0.0.1"||!anon||!service)throw Error("Supabase local requerido");
const password=crypto.randomUUID();
const check=(condition,label)=>{if(!condition)throw Error(label);};
const post=(path,body,token=anon,key=anon)=>fetch(base+path,{method:"POST",
 headers:{apikey:key,Authorization:"Bearer "+token,"Content-Type":"application/json"},
 body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
const clients={};
for(const role of ["owner","representative","client"]){
 const email=role+"@release-v25.example.com";
 const created=await post("/auth/v1/admin/users",{email,password,email_confirm:true,app_metadata:{v25_fixture_role:role}},service,service);
 check(created.ok,role+" creación Auth HTTP "+created.status);
 const login=await post("/auth/v1/token?grant_type=password",{email,password});
 check(login.ok,role+" autenticación HTTP "+login.status);
 const session=await login.json();
 clients[role]=(name,args={})=>post("/rest/v1/rpc/"+name,args,session.access_token);
}
async function call(actor,name,args={}){
 const response=await clients[actor](name,args);
 check(response.ok,actor+" "+name+" HTTP "+response.status);
 return response.json();
}
const repair=(action,id)=>call("owner","eli_operational_repair",{p_action:action,p_id:id||null});
const denied=async(actor,name,args)=>check((await clients[actor](name,args)).status===403,actor+" permiso "+name);
const task=crypto.randomUUID();
const operation=(action,extra={})=>call("owner","eli_operation_task",{p_action:action,p_task:task,...extra});
const diagnosis="90000000-0000-4000-8000-000000000001";
const date="2026-12-08";

check((await repair("inspect_push")).estado==="detenida","diagnóstico anterior de push");
await denied("representative","eli_operational_repair",{p_action:"resume_push"});
await denied("client","eli_operational_repair",{p_action:"retry_diagnostic",p_id:diagnosis});
check((await repair("resume_push")).estado==="reactivada","reactivación de push");
check((await repair("inspect_push")).estado==="activa","verificación posterior de push");
check((await repair("resume_push")).estado==="ya_activa","duplicado de push");
check((await repair("retry_diagnostic",diagnosis)).estado==="reencolada","reintento transitorio");
check((await repair("retry_diagnostic",diagnosis)).estado==="no_reintentable","reintento duplicado");
console.log("PASS inspect_push, resume_push, retry_diagnostic y rechazo de duplicados/roles");

await operation("start",{p_objective:"Validar el monitor aislado",p_plan:["monitor","repair_monitor"]});
await denied("owner","eli_operation_task",{p_action:"confirm_monitor",p_task:task,p_request:crypto.randomUUID()});
const ready=await operation("advance",{p_request:crypto.randomUUID()});
check(ready.state==="approval"&&ready.evidence[0]?.estado==="verificada"&&ready.evidence[0]?.resultado?.automatizaciones[0]?.active===false,"monitor diagnosticado antes de autorizar");
const confirmation=crypto.randomUUID();
const repaired=await operation("confirm_monitor",{p_request:confirmation});
check(repaired.state==="complete"&&repaired.evidence[1]?.resultado?.configuracion_verificada===true&&repaired.evidence[1]?.resultado?.cambio_aplicado===true,"restauración verificada");
const repeated=await operation("confirm_monitor",{p_request:confirmation});
check(JSON.stringify(repaired)===JSON.stringify(repeated),"confirmación repetida");
check(await call("owner","eli_control_restore_monitor")===false,"restauración idempotente");
await denied("representative","eli_control_restore_monitor");
console.log("PASS monitor: diagnóstico, aprobación, restauración y repetición inocua");

const agenda=await call("representative","whatseli_agenda_day",{p_date:date});
check(agenda.length===1&&agenda[0].fecha===date,"agenda autorizada de representante");
await denied("client","whatseli_agenda_day",{p_date:date});
const academy=await call("client","eli_client_information",{p_topic:"academy"});
check(academy.matriculas_propias===1&&academy.aprobadas===1,"matrículas propias de clienta");
const catalogue=await call("client","eli_client_information",{p_topic:"prices"});
check(catalogue.length===1&&catalogue[0].servicio==="Servicio ficticio","catálogo permitido");
check(!(await post("/rest/v1/rpc/eli_client_information",{p_topic:"academy"})).ok,"rechazo anónimo");
await denied("client","eli_v25_adapt_operation_task",{p_task:task,p_step:2,p_tool:"access",p_hypothesis:"Hipótesis ficticia"});
console.log("PASS agenda de representante, Academia propia, catálogo cliente y RPC definitiva protegida");
