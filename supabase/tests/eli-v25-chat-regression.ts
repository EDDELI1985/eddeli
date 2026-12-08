const base=Deno.env.get("API_URL"), anon=Deno.env.get("ANON_KEY"), service=Deno.env.get("SERVICE_ROLE_KEY");
if(new URL(base).hostname!=="127.0.0.1"||!anon||!service)throw Error("Supabase local requerido");
const password=crypto.randomUUID();
const check=(condition,label)=>{if(!condition)throw Error(label);};
const post=(path,body,token=anon,key=anon)=>fetch(base+path,{method:"POST",
 headers:{apikey:key,Authorization:"Bearer "+token,"Content-Type":"application/json"},
 body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
const clients={}, sessions={};
for(const role of ["owner","representative","client"]){
 const email=role+"@release-v25.example.com";
 const created=await post("/auth/v1/admin/users",{email,password,email_confirm:true,app_metadata:{v25_fixture_role:role}},service,service);
 check(created.ok,role+" creación Auth HTTP "+created.status);
 const login=await post("/auth/v1/token?grant_type=password",{email,password});
 check(login.ok,role+" autenticación HTTP "+login.status);
 const session=await login.json();
 sessions[role]=session;
 clients[role]=(name,args={})=>post("/rest/v1/rpc/"+name,args,session.access_token);
}

Deno.env.set("SUPABASE_URL",base);
Deno.env.set("SUPABASE_ANON_KEY",anon);
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY",service);
Deno.env.set("WHATSELI_OWNER_EMAIL",sessions.owner.user.email);
Deno.env.set("WHATSELI_REPRESENTATIVE_USER_ID",sessions.representative.user.id);
await import("../functions/whatseli-chat/index.ts");
function send(role,message,request_id=crypto.randomUUID()){
 const headers={"Content-Type":"application/json"};
 if(role)headers.Authorization="Bearer "+sessions[role].access_token;
 return fetch("http://127.0.0.1:8000",{method:"POST",headers,body:JSON.stringify({message,request_id}),signal:AbortSignal.timeout(7000)});
}
async function reply(role,message,id){
 const response=await send(role,message,id);
 check(response.ok,role+" flujo "+message+" HTTP "+response.status);
 return (await response.json()).reply;
}
check(/autorizar su reactivación/.test(await reply("owner","Repara notificaciones push")),"inspección de notificaciones desde el chat");
check(/representante/i.test(await reply("representative","Hola ELI")),"reconocimiento de representante");
check(/verificada/i.test(await reply("representative","Prepara una tarea para consultar la agenda de hoy")),"consulta propia de agenda en WhatsEli");
check(/elibeautystudio/i.test(await reply("client","Quiero reservar una cita")),"orientación de citas");
const rid=crypto.randomUUID();
const club=await reply("client","¿Cómo veo mis sellos del Club?",rid);
check(/Club de Fans ELI/i.test(club),"orientación del Club");
check(await reply("client","Otro mensaje",rid)===club,"mensaje duplicado");
check(/Academia/i.test(await reply("client","¿Qué cursos tiene la Academia?")),"orientación de Academia");
check(/Guardé tu recuerdo privado/.test(await reply("client","Recuerda: seguimiento ficticio desde el chat")),"compatibilidad del comando de memoria");
check((await send(null,"Hola")).status===401,"rechazo sin sesión");
console.log("PASS WhatsEli autenticado con tres perfiles, agenda, Club, Academia, memoria y notificaciones");
Deno.exit(0);
