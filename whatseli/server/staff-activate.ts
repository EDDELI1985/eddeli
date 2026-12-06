import {createClient} from "npm:@supabase/supabase-js@2.49.4";
const origin="https://eddeli1985.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
function reply(status:number,body:object){return new Response(JSON.stringify(body),{status,headers});}
Deno.serve(async req=>{
 if(req.headers.get("origin")!==origin)return reply(403,{ok:false});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{ok:false});
 try {
 const raw=await req.text();if(raw.length>2048)return reply(400,{ok:false});
 const {token,password}=JSON.parse(raw);
 if(typeof token!=="string"||! /^[0-9a-f]{64}$/.test(token)||typeof password!=="string"||password.length<12||password.length>64||new TextEncoder().encode(password).length>72||!/[A-Z]/.test(password)||!/[a-z]/.test(password)||!/[0-9]/.test(password)||!/[^A-Za-z0-9]/.test(password))return reply(400,{ok:false,error:"Datos de activación o contraseña no válidos."});
 const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");const url=Deno.env.get("SUPABASE_URL");if(!key||!url)return reply(503,{ok:false,error:"Servicio no disponible."});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,"0")).join("");
 const claim=await db.rpc("whatseli_claim_staff_activation",{p_hash:hash});if(claim.error)return reply(503,{ok:false,error:"No se pudo validar la activación."});
 if(!claim.data)return reply(403,{ok:false,error:"Invitación no válida, caducada o ya utilizada."});
 const existing=await db.auth.admin.getUserById(claim.data);
 if(existing.error||!existing.data.user||existing.data.user.email_confirmed_at||existing.data.user.last_sign_in_at)return reply(409,{ok:false,error:"La cuenta requiere revisión de la propietaria."});
 const result=await db.auth.admin.updateUserById(claim.data,{password,email_confirm:true});
 if(result.error)return reply(409,{ok:false,error:"No se pudo activar la cuenta. Solicita otra invitación privada a la propietaria."});
 return reply(200,{ok:true});
 }catch{return reply(400,{ok:false,error:"No se pudo completar la activación."});}
});