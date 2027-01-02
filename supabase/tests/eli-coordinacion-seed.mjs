// Real isolated Supabase Auth + PostgREST + chat, no HTTP mocks.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
const {API_URL:base,ANON_KEY:anon,SERVICE_ROLE_KEY:service,TEST_PASSWORD:password}=process.env;
if(!/^http:\/\/(127\.0\.0\.1|localhost):54321$/.test(base)||!service||!anon||!password)throw Error("disposable project only");
const owner="owner-v27@example.test",client="guest-v27@example.test";
function sql(query){
 return execFileSync("docker",["exec","-i","supabase_db_eli-dialog-test","psql","-X","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1","-At"],{input:query,encoding:"utf8"}).trim();
}
async function request(path,data,token=service,allowFailure=false){
 const r=await fetch(base+path,{method:data?"POST":"GET",headers:{apikey:token===service?service:anon,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:data?JSON.stringify(data):undefined});
 if(allowFailure)return r;
 if(!r.ok)throw Error(path.split("?")[0]+" HTTP "+r.status);
 const t=await r.text();return t?JSON.parse(t):null;
}
async function login(email){
 const data=await request("/auth/v1/token?grant_type=password",{email,password},anon);
 assert.ok(data.access_token);return data.access_token;
}
 for(const email of [owner,client]){
  const user=await request("/auth/v1/admin/users",{email,password,email_confirm:true});
  assert.match(user.id,/^[a-f0-9-]{36}$/);
  sql("insert into public.profiles values ('"+user.id+"','"+(email===owner?"admin":"client")+"','approved'); insert into public.whatseli_contacts(user_id) values ('"+user.id+"');");
 }

const other=await login(client);
assert.equal((await request("/rest/v1/rpc/eli_owner_outcomes",{},other,true)).status,403);
sql("insert into public.whatseli_messages(user_id,request_id,sender,body,created_at) select private.eli_owner_id(),gen_random_uuid(),'user',b,now() - delta from (values ('El proyecto Brisa se lanza el viernes',interval '2 hours 3 minutes'),('Me equivoqué, lo hacemos el sábado',interval '2 hours')) x(b,delta);");
assert.deepEqual(await request("/rest/v1/whatseli_messages?select=body",null,other),[]);
console.log("QA_ISOLATION client 403 and no visible owner history");
