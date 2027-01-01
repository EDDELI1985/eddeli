(() => {
 "use strict";
 window.eliGuardarDirecto=async(site,apiKey,storage)=>{
  const $=id=>document.getElementById(id);
  const form=$("quickSave"),email=$("saveEmail"),password=$("savePassword"),sessionBox=$("saveSession");
  const intro=$("saveIntro"),notice=$("saveFeedback"),retry=$("saveRetry");
  const mail=value=>String(value||"").trim().toLowerCase();
  let local=null;
  try{if(!sessionStorage.getItem(storage))local=await window.eliDispositivo?.selected()}catch{}
  const ticket=()=>{try{
   return sessionStorage.getItem(storage)||(local&&sessionStorage.getItem(window.eliDispositivo.selection)===local.id?local.secret:null);
  }catch{return null}};
  const original=ticket();
  let db,displayed,waiting="",busy=false,done=false,alive=true,subscription;
  const report=t=>{notice.textContent=t};
  function block(on){
   busy=on;
   for(const el of document.querySelectorAll("#saveCard input,#saveCard button"))el.disabled=on;
  }
  function stop(){
   waiting="";password.value="";subscription?.unsubscribe();subscription=null;
  }
  window.addEventListener("pagehide",()=>{alive=false;stop()});
  function expired(){
   stop();form.hidden=sessionBox.hidden=retry.hidden=true;
   $("saveBack").hidden=true;$("saveList").hidden=false;
   intro.textContent="Abre «Guardar chat» desde la conversación original en la misma pestaña.";
   report("Si ya lo guardaste, entra en Mis chats del salón. Tu cita sigue igual.");
  }
  function credentials(){
   displayed=null;sessionBox.hidden=true;form.hidden=false;retry.hidden=true;
   $("saveJoin").hidden=false;$("saveEnter").className="secondary";
   password.autocomplete="new-password";$("saveHint").textContent="Para crear una cuenta, usa al menos 8 caracteres.";
  }
  function existing(user){
   displayed={id:user.id,email:mail(user.email)};
   form.hidden=true;sessionBox.hidden=false;retry.hidden=true;
   $("accountLabel").textContent=user.email;password.value="";
  }
  function waitingEmail(address){
   credentials();waiting=mail(address);
   $("saveJoin").hidden=true;$("saveEnter").className="";password.autocomplete="current-password";
   $("saveHint").textContent="Si ya confirmaste tu correo, entra con tu contraseña.";
   report("Revisa tu correo y confirma tu cuenta. Mantén esta pestaña abierta y vuelve aquí. Si ya tenías cuenta, pulsa Entrar.");
  }
  function fail(e){
   if(done||!alive)return;
   if(e.message==="expired"){expired();return}
   if(e.message==="switch"){waiting="";credentials();report("La cuenta ha cambiado. Entra con tu propio correo para guardar la conversación.");return}
   if(e.message==="limit"){report("Espera cinco minutos y vuelve a intentarlo. Tu cita sigue igual.");return}
   if(e.code==="email_not_confirmed"){waitingEmail(email.value);return}
   if(e.code==="invalid_credentials"||e.code==="user_already_exists"||e.code==="email_exists"){
    report("Revisa el correo y la contraseña. Si ya tienes cuenta, usa «Ya tengo cuenta · Entrar».");return;
   }
   if(e.code==="weak_password"||e.code==="same_password"){report("Elige una contraseña más fuerte, combinando letras, números y símbolos.");return}
   if(e.status===429||/rate_limit/.test(e.code||"")){report("Se alcanzó el límite de intentos. Espera unos minutos antes de volver a probar.");return}
   if(e.message==="unconfirmed"){report("Confirma el correo de tu cuenta antes de guardar tu chat.");return}
   report("No pudimos comprobar el guardado. Revisa tu conexión y tus chats antes de repetir.");
   $("saveList").hidden=false;retry.hidden=false;
  }
  async function rpc(path,args,access){
   if(!alive||ticket()!==original)throw Error("expired");
   const headers={"Content-Type":"application/json",apikey:apiKey};
   if(access)headers.Authorization="Bearer "+access;
   const res=await fetch(site+"/rest/v1/rpc/"+path,{method:"POST",headers,redirect:"error",cache:"no-store",
    signal:AbortSignal.timeout(12000),body:JSON.stringify(args)});
   const data=await res.json();
   if(!res.ok)throw Error(data.message==="Acceso no disponible"?"expired":data.code==="42501"?"unconfirmed":"retry");
   return data;
  }
  async function current(){const r=await db.auth.getSession();if(r.error)throw r.error;return r.data.session}
  async function checked(session,expected){
   if(!session?.access_token||!expected?.id||!expected.email||!alive)throw Error("switch");
   const {data,error}=await db.auth.getUser(session.access_token),account=data?.user;
   if(error||!account||account.id!==expected.id||mail(account.email)!==expected.email)throw Error("switch");
   if(!account.email_confirmed_at||account.is_anonymous)throw Error("unconfirmed");
   return account;
  }
  async function same(expected){
   const session=await current();
   if(session?.user?.id!==expected.id||mail(session?.user?.email)!==expected.email||!alive)throw Error("switch");
   return session;
  }
  async function save(session,expected){
   report("Guardando tu conversación…");
   const account=await checked(session,expected);await same(expected);
   // Request the one-use transfer only after authentication. Keep it in memory only.
   let pass=await rpc("eli_cita_pase",{secret:original});
   if(pass.wait){
    report("Preparando el acceso. Espera unos segundos…");
    await new Promise(resolve=>setTimeout(resolve,10100));await same(expected);
    pass=await rpc("eli_cita_pase",{secret:original});
   }
   if(!/^[A-F0-9]{16}$/.test(pass.code))throw Error("retry");
   await same(expected);
   // Pin the request to the exact validated session, even if a different tab changes accounts.
   const result=await rpc("eli_cita_mia",{op:"claim",pin:pass.code},session.access_token);
   if(result.wait)throw Error("limit");
   if(!result.id)throw Error("expired");
   if(ticket()===original)sessionStorage.removeItem(storage);
   if(local)try{await window.eliDispositivo.forgetLocal(local.id)}catch{}
   await same(expected);
   done=true;stop();$("saveCard").hidden=true;$("saveSuccess").hidden=false;
   history.replaceState(null,"","./");
   window.eliMisCitas.view("direct",db,account,result.id);
  }
  async function run(fn){
   if(busy||!alive||done)return;
   block(true);retry.hidden=true;
   try{await fn()}catch(err){fail(err)}finally{block(false)}
  }
  async function resume(){
   if(!waiting||busy||done||!alive)return;
   await run(async()=>{
    const session=await current();
    if(!session||mail(session.user.email)!==waiting||!session.user.email_confirmed_at)return;
    const expected={id:session.user.id,email:waiting};
    waiting="";await save(session,expected);
   });
  }
  async function start(){
   if(!/^[a-f0-9]{64}$/.test(original||"")){expired();return}
   await rpc("eli_cita_guest",{secret:original,after_n:9007199254740991});
   const session=await current();
   if(session){
    const checkedUser=await checked(session,{id:session.user.id,email:mail(session.user.email)});
    existing(checkedUser);report("Guarda el chat solo si esta cuenta es tuya.");
   }else{credentials();report("")}
  }
  retry.onclick=()=>void run(start);
  $("saveElse").onclick=()=>{waiting="";credentials();report("Al entrar con otro correo cambiarás de cuenta en este dispositivo.");email.focus()};
  $("saveHere").onclick=()=>void run(async()=>save(await current(),displayed));
  form.onsubmit=event=>{
   event.preventDefault();
   const address=email.value.trim(),mode=event.submitter?.value||"new";
   if(mode==="new"&&password.value.length<8){report("Usa al menos 8 caracteres para crear la cuenta.");return}
   void run(async()=>{
    waiting="";const auth={email:address,password:password.value};
    report(mode==="new"?"Creando tu cuenta…":"Entrando en WhatsELI…");
    const result=mode==="new"?await db.auth.signUp({...auth,options:{emailRedirectTo:new URL("./",location.href).href}}):
     await db.auth.signInWithPassword(auth);
    if(result.error)throw result.error;
    password.value="";
    const session=result.data.session;
    if(!session){waitingEmail(address);return}
    await save(session,{id:session.user.id,email:mail(address)});
   });
  };
  email.oninput=()=>{if(waiting&&mail(email.value)!==waiting){waiting="";credentials();report("")}};
  window.eliMisCitas?.installation();
  if(!window.supabase){report("No se pudo cargar el acceso. Vuelve a conectarte.");retry.hidden=false;retry.onclick=()=>location.reload();return}
  db=window.supabase.createClient(site,apiKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  subscription=db.auth.onAuthStateChange(event=>{
   if(waiting&&event==="SIGNED_IN")setTimeout(()=>void resume(),0);
  }).data.subscription;
  window.addEventListener("focus",()=>void resume());
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)void resume()});
  await run(start);
 };
})();
