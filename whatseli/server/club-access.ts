import { createClient } from "npm:@supabase/supabase-js@2.49.4";
const origin="https://eddeli1985.github.io";
const clubUrl="https://zhqgtbbcnycsieqzbpro.supabase.co";
const clubKey="sb_publishable_d3KzzBG8sXIz_p9YJ1jR4A_2x6xbKJb";
const targetUrl=Deno.env.get("SUPABASE_URL")||"";
const targetKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const targetPublic="sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Vary":"Origin"};
const reply=(status:number,code:string,data:Record<string,unknown>={})=>Response.json({code,...data},{status,headers:cors});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
Deno.serve(async(req)=>{
 if(req.headers.get("origin")!==origin)return reply(403,"invalid_origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply(405,"invalid_method");
 if(!targetUrl||!targetKey)return reply(503,"unavailable");
 const token=req.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9._-]{30,8192})$/)?.[1];
 if(!token)return reply(401,"club_session_required");
 // Only the authenticated Club subject is accepted; no client-supplied UUID,
 // real email, password, role, or account linking instruction is accepted.
 try {
  const club=createClient(clubUrl,clubKey,{...options,global:{headers:{Authorization:"Bearer "+token}}});
  const verified=await club.auth.getUser(token);
  const source=verified.data.user;
  if(verified.error||!source||source.is_anonymous||!uuid.test(source.id))return reply(401,"club_session_required");
  if(source.banned_until&&Date.parse(source.banned_until)>Date.now())return reply(403,"club_access_unavailable");
  const sourceProfile=await club.from("club_community_profiles").select("display_name").eq("id",source.id).maybeSingle();
  if(sourceProfile.error||!sourceProfile.data)return reply(403,"club_profile_required");
  const name=String(sourceProfile.data.display_name||"").trim().slice(0,100);
  if(name.length<2)return reply(403,"club_profile_required");
  const admin=createClient(targetUrl,targetKey,options);
  const throttle=await admin.rpc("whatseli_club_reserve_access",{p_club_user:source.id});
  if(throttle.error)return reply(503,"unavailable");
  if(throttle.data!==true)return reply(429,"try_later");
  // Internal, non-deliverable alias. It does NOT assert ownership of a real mailbox.
  const alias=source.id.toLowerCase()+"@whatseli-club.invalid";
  const get=()=>admin.auth.admin.getUserById(source.id);
  let result=await get();
  if(!result.data.user){
   if(result.error?.status!==404&&result.error?.code!=="user_not_found")return reply(503,"unavailable");
   const random=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,"0")).join("")+"Aa1!";
   const created=await admin.auth.admin.createUser({id:source.id,email:alias,password:random,email_confirm:true,app_metadata:{whatseli_club_source:source.id},user_metadata:{full_name:name}});
   if(created.error) { result=await get(); } else { result=created; }
  }
  const account=result.data.user;
  if(result.error||!account||account.id!==source.id||account.email!==alias||account.app_metadata.whatseli_club_source!==source.id)return reply(409,"identity_conflict");
  if(account.banned_until&&Date.parse(account.banned_until)>Date.now())return reply(403,"account_unavailable");
  const role=await admin.from("profiles").select("role,approval_status").eq("id",account.id).maybeSingle();
  if(role.error||!role.data||role.data.role!=="student")return reply(403,"account_unavailable");
  const contact=await admin.from("whatseli_contacts").upsert({user_id:account.id,display_name:name,phone:null},{onConflict:"user_id",ignoreDuplicates:true});
  if(contact.error)return reply(503,"unavailable");
  const details=await admin.from("whatseli_profile_details").upsert({user_id:account.id,share_presence:false,discover_by_phone:false},{onConflict:"user_id",ignoreDuplicates:true});
  if(details.error)return reply(503,"unavailable");
  // Exchange a one-use internal auth link only after the source and mapping are validated.
  const link=await admin.auth.admin.generateLink({type:"magiclink",email:alias});
  if(link.error||link.data.user.id!==account.id||!link.data.properties.hashed_token)return reply(503,"unavailable");
  const auth=createClient(targetUrl,targetPublic,options);
  const signed=await auth.auth.verifyOtp({token_hash:link.data.properties.hashed_token,type:"email"});
  const session=signed.data.session;
  if(signed.error||!session||signed.data.user?.id!==account.id)return reply(503,"unavailable");
  return reply(200,"ok",{access_token:session.access_token,refresh_token:session.refresh_token});
 }catch{return reply(503,"unavailable");}
});
