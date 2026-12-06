const origin="https://eddeli1985.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
const b64=(b:Uint8Array)=>btoa(String.fromCharCode(...b)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const bytes=(s:string)=>new TextEncoder().encode(s);
const decode=(s:string)=>atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"="));
const allowed=(s:unknown)=>{if(typeof s!=="string"||s.length>2048)return false;try{const u=new URL(s);return u.protocol==="https:"&&!u.port&&!u.username&&!u.password&&!u.hash&&/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(u.hostname)&&u.pathname.length>1}catch{return false}};
const base=Deno.env.get("SUPABASE_URL")||"";
const publicKey=Deno.env.get("SUPABASE_ANON_KEY")||"sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf";
const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");let key=legacy;
if(!key){try{key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default}catch{}}
async function rpc(name:string,args:Record<string,unknown>={}){const headers:Record<string,string>={apikey:key||"","Content-Type":"application/json"};if(legacy)headers.Authorization="Bearer "+key;const r=await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",headers,body:JSON.stringify(args)});if(!r.ok)throw Error("RPC "+name+" "+r.status);const body=await r.text();return body?JSON.parse(body):null}
async function keys(){const pair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);const pub=b64(new Uint8Array(await crypto.subtle.exportKey("raw",pair.publicKey)));const priv=JSON.stringify(await crypto.subtle.exportKey("jwk",pair.privateKey));const rows=await rpc("whatseli_push_keys",{p_public:pub,p_private:priv});if(!rows?.[0]?.public_key||!rows[0].private_key)throw Error("Key unavailable");return rows[0]}
const from64=(s:string)=>Uint8Array.from(decode(s),x=>x.charCodeAt(0));
function concat(...parts:Uint8Array[]){const result=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let offset=0;for(const p of parts){result.set(p,offset);offset+=p.length;}return result;}
async function hkdf(ikm:Uint8Array,salt:Uint8Array,info:Uint8Array,len:number){const k=await crypto.subtle.importKey("raw",ikm,"HKDF",false,["deriveBits"]);return new Uint8Array(await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",salt,info},k,len*8));}
async function encryptPush(p256dh:string,auth:string){const client=from64(p256dh),secret=from64(auth);if(client.length!==65||client[0]!==4||secret.length!==16)throw Error("Invalid subscription");const pair=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);const peer=await crypto.subtle.importKey("raw",client,{name:"ECDH",namedCurve:"P-256"},false,[]);const shared=new Uint8Array(await crypto.subtle.deriveBits({name:"ECDH",public:peer},pair.privateKey,256));const server=new Uint8Array(await crypto.subtle.exportKey("raw",pair.publicKey));const ikm=await hkdf(shared,secret,concat(bytes("WebPush: info\0"),client,server),32);const salt=crypto.getRandomValues(new Uint8Array(16));const cek=await hkdf(ikm,salt,bytes("Content-Encoding: aes128gcm\0"),16);const nonce=await hkdf(ikm,salt,bytes("Content-Encoding: nonce\0"),12);const aes=await crypto.subtle.importKey("raw",cek,"AES-GCM",false,["encrypt"]);const payload=concat(bytes(JSON.stringify({kind:"message"})),new Uint8Array([2]));const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce,tagLength:128},aes,payload));return concat(salt,new Uint8Array([0,0,16,0,65]),server,encrypted);}
async function send(endpoint:string,keys:{public_key:string;private_key:string},p256dh?:string,auth?:string){if(!allowed(endpoint))return "expired";const u=new URL(endpoint);const signing=await crypto.subtle.importKey("jwk",JSON.parse(keys.private_key),{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);const jwt=b64(bytes(JSON.stringify({typ:"JWT",alg:"ES256"})))+"."+b64(bytes(JSON.stringify({aud:u.origin,exp:Math.floor(Date.now()/1000)+3600,sub:origin+"/eddeli/whatseli/"})));const sig=b64(new Uint8Array(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},signing,bytes(jwt))));const headers:Record<string,string>={Authorization:"vapid t="+jwt+"."+sig+", k="+keys.public_key,TTL:"3600",Urgency:"high",Topic:"whatseli"};let body:Uint8Array|undefined;if(p256dh&&auth){body=await encryptPush(p256dh,auth);headers["Content-Encoding"]="aes128gcm";headers["Content-Type"]="application/octet-stream";}const r=await fetch(endpoint,{method:"POST",headers,body,redirect:"error",signal:AbortSignal.timeout(7000)});if(r.status===404||r.status===410)return "expired";return r.ok?"ok":"retry"}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return reply({error:"Método no permitido"},405);
 if(!base||!key)return reply({error:"Configuración no disponible"},503);
 try{
 const input=await req.json();
 if(input.action==="dispatch"){
 const secret=req.headers.get("x-whatseli-dispatch")||"";
 if(!/^[a-f0-9]{64}$/.test(secret)||!(await rpc("whatseli_push_dispatch_allowed",{p_secret:secret})))return reply({error:"No autorizado"},403);
 const k=await keys();const jobs=await rpc("whatseli_push_claim_v2");if(!jobs?.length)return reply({processed:0,ready:true});let ok=0;
 for(const j of jobs){let result="retry";try{result=await send(j.endpoint,k,j.p256dh,j.auth_secret)}catch{}if(result==="ok")ok++;await rpc("whatseli_push_finish",{p_endpoint:j.endpoint,p_user:j.user_id,p_session:j.session_id,p_pending:j.pending,p_result:result});}
 return reply({processed:jobs.length,accepted:ok});
 }
 if(req.headers.get("origin")!==origin)return reply({error:"Origen no permitido"},403);
 const token=req.headers.get("authorization")||"";if(!token.startsWith("Bearer "))return reply({error:"Inicia sesión"},401);
 const auth=await fetch(base+"/auth/v1/user",{headers:{apikey:publicKey,Authorization:token}});if(!auth.ok)return reply({error:"Sesión no válida"},401);const user=await auth.json();if(!user.id)return reply({error:"Sesión no válida"},401);
 const claims=JSON.parse(decode(token.slice(7).split(".")[1]));const session=claims.session_id;if(claims.sub!==user.id||!session)return reply({error:"Sesión no válida"},401);
 if(input.action==="key"){const k=await keys();return reply({publicKey:k.public_key})}
 if(input.action==="register"){if(!allowed(input.endpoint))return reply({error:"Proveedor de notificaciones no compatible"},400);const withKeys=typeof input.p256dh==="string"&&typeof input.auth==="string";const success=withKeys?await rpc("whatseli_push_register_v2",{p_user:user.id,p_session:session,p_endpoint:input.endpoint,p_p256dh:input.p256dh,p_auth:input.auth}):await rpc("whatseli_push_register",{p_user:user.id,p_session:session,p_endpoint:input.endpoint});return success?reply({ok:true}):reply({error:"Completa tu perfil"},403)}
 if(input.action==="remove"){if(!allowed(input.endpoint))return reply({error:"Dispositivo no válido"},400);await rpc("whatseli_push_remove",{p_user:user.id,p_endpoint:input.endpoint});return reply({ok:true})}
 return reply({error:"Acción no válida"},400);
 }catch(e){console.error("WhatsEli push error",e instanceof Error?e.message:"unknown");return reply({error:"No se pudo completar la operación de notificaciones"},503)}
});