(() => {
 "use strict";
 const by=id=>document.getElementById(id);
 function node(tag,cls="",text=""){
  const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;
 }
 function button(text,fn,cls=""){
  const b=node("button",cls,text);b.type="button";b.onclick=fn;return b;
 }
 let promptInstall,installed=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
 if(by("citaGuest")||by("crDirect")){
  window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();promptInstall=event});
  window.addEventListener("appinstalled",()=>{installed=true;promptInstall=null});
  if("serviceWorker" in navigator)navigator.serviceWorker.register("../sw.js",{scope:"../"}).catch(()=>{});
 }
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 const guide=ios?"En Safari, pulsa Compartir y Añadir a pantalla de inicio. Si aparece Abrir como app web, actívalo y pulsa Añadir. Abre EDDELI y toca WhatsELI.":"En Chrome, abre el menú ⋮ y elige Instalar y crear acceso directo o Añadir a pantalla de inicio. Pulsa Instalar si aparece. Después abre EDDELI y toca WhatsELI.";
 function installation(){
  const place=by("installHere");if(!place||installed)return;
  place.hidden=false;
  const help=node("p","",guide);help.hidden=true;
  const change=button("Instalar EDDELI",async()=>{
   if(!promptInstall){help.hidden=!help.hidden;return}
   const event=promptInstall;promptInstall=null;
   try{await event.prompt();const choice=await event.userChoice;if(choice.outcome==="accepted"){place.hidden=true;return}}catch{}
   help.hidden=false;
  },"secondary");
  place.append(change,help);
  addEventListener("appinstalled",()=>{place.hidden=true},{once:true});
 }
 function invite(root,log,actions,portrait,issue,device){
  let pass=null,busy=false;
  const panel=node("dialog","crPass");panel.setAttribute("aria-label","Guardar mi conversación");
  const hint=node("p","","Copia tu código antes de salir. No lo compartas con nadie, ni con el salón. Quien lo use primero podrá leer este chat.");
  const code=node("output","crCode");code.setAttribute("aria-label","Código privado");
  const expires=node("small"),note=node("p","crPassNote");note.setAttribute("role","status");
  const copy=button("Copiar código",async()=>{
   try{await navigator.clipboard.writeText(code.textContent);note.textContent="Código copiado. Pégalo en Mis chats del salón."}
   catch{note.textContent="Mantén pulsado el código para copiarlo o anótalo."}
  },"crSend");
  const steps=node("p","",guide);
  const install=button("Instalar EDDELI",async()=>{
   if(!promptInstall){steps.hidden=false;return}
   const event=promptInstall;promptInstall=null;
   try{await event.prompt();const choice=await event.userChoice;
    if(choice.outcome==="accepted"){note.textContent="Abre EDDELI, entra en WhatsELI y pega tu código.";install.hidden=true;return}
   }catch{}
   steps.hidden=false;
  });
  const open=node("a","","Abrir WhatsELI y guardar");open.href="./?guardar=cita";
  const instructions=node("div","crSteps");
  const info=node("p","","Entra con tu correo o crea tu cuenta. En «Mis chats del salón», pega el código y confirma. Si cambias de navegador, lleva el código contigo.");
  const refresh=button("Generar otro código",()=>void show(installed,true));
  instructions.append(hint,code,expires,copy,install,steps,info,open);
  panel.append(node("h2","","Guarda tu conversación"),instructions,note,refresh,button("Volver al chat",()=>panel.close()));
  root.append(panel);
  async function show(already=false,renew=false){
   if(busy)return;
   if(!panel.open)panel.showModal();
   steps.hidden=already||installed||!!promptInstall;
   install.hidden=already||installed||!promptInstall;
   instructions.hidden=true;refresh.hidden=true;note.textContent="Preparando tu código…";
   try{
    busy=true;
    if(!pass||renew||Date.parse(pass.until)<=Date.now()){
     const result=await issue();
     if(result.wait){note.textContent="Espera diez segundos antes de generar otro código.";refresh.hidden=false;return}
     if(!/^[A-F0-9]{16}$/.test(result.code))throw Error();
     pass=result;
    }
    code.textContent=pass.code.match(/.{4}/g).join("-");
    expires.textContent="Un solo uso · válido hasta las "+new Date(pass.until).toLocaleTimeString("es",{hour:"2-digit",minute:"2-digit"})+". El registro no amplía este plazo.";
    note.textContent="Mantén el chat abierto hasta guardarlo. «Cerrar chat» anula este código.";
    instructions.hidden=false;
   }catch{note.textContent="No se pudo obtener el código. Comprueba tu conexión y vuelve a intentarlo.";refresh.hidden=false}
   finally{busy=false}
  }
  const options=node("dialog","crPass crOptions");
  options.setAttribute("aria-label","Opciones de mi chat");
  const more=button("Opciones",async()=>{
   options.showModal();
   other.replaceChildren();
   try{
    const rows=await window.eliDispositivo.choices();
    for(const entry of rows){
     if(entry.id===device.id)continue;
     const when=new Date(entry.at).toLocaleString("es",{dateStyle:"short",timeStyle:"short"});
     other.append(button("Otra cita guardada · "+when,()=>{
      window.eliDispositivo.select(entry.id);location.replace("./cita.html");
     }));
    }
   }catch{}
  });
  const other=node("div"),clear=button("Olvidar en este dispositivo",()=>{
   if(confirm("Se cerrará este chat y perderás el acceso guardado en este navegador. Tu cita seguirá en la agenda. ¿Continuar?")){
    options.close();void keep(true);
   }
  });
  const account=button("Vincular a mi cuenta",()=>location.assign("./guardar.html"));
  const transfer=button("Usar otro dispositivo",()=>{options.close();void show(true)});
  // This is a local invitation, never a message in the transcript or an opt-in to push.
  const choiceKey="eddeli-invitacion-cita-v1";
  let invitation=null;
  function dismiss(){
   invitation?.remove();invitation=null;
   try{localStorage.setItem(choiceKey,"omitida")}catch{}
  }
  const installHelp=node("p","",guide);
  installHelp.hidden=true;
  async function installFrom(help){
   if(installed){dismiss();return}
   const event=promptInstall;
   if(event){
    promptInstall=null;
    try{
     await event.prompt();
     const choice=await event.userChoice;
     if(choice.outcome==="accepted"||choice.outcome==="dismissed"){dismiss();return}
    }catch{}
   }
   help.hidden=false;
   help.scrollIntoView({block:"nearest"});
  }
  const shortcut=button("Instalar EDDELI",()=>void installFrom(installHelp));
  shortcut.hidden=installed;
  window.addEventListener("appinstalled",()=>{shortcut.hidden=installHelp.hidden=true;dismiss()},{once:true});
  function offerInstall(){
   if(!device.id||installed||invitation||!root.isConnected)return;
   try{if(localStorage.getItem(choiceKey))return}catch{}
   invitation=node("div","crBubble crInvite");
   invitation.setAttribute("role","group");
   invitation.setAttribute("aria-label","EDDELI en tu teléfono");
   const author=node("small","crAuthor");
   author.append(portrait,node("span","","ELI · Asistente virtual"));
   const help=node("p","",guide+" Si no ves tu cita en la aplicación, vuelve a este navegador.");
   help.hidden=true;help.setAttribute("role","status");
   const download=button("Descargar EDDELI",()=>void installFrom(help),"crSend");
   const later=button("Ahora no",()=>{dismiss();more.focus({preventScroll:true})},"crTransfer");
   invitation.append(author,node("span","","¿Quieres tener EDDELI en tu pantalla de inicio? 💛 También puedes volver a WhatsELI desde este navegador para leer los mensajes de tu cita."),download,help,later);
   log.append(invitation);
   log.scrollTop=log.scrollHeight;
  }
  options.append(node("h2","","Mi chat de la cita"),other,
   node("p","","En un teléfono compartido, olvida el acceso al terminar. Para cambiar de navegador o recuperar el chat después de borrar datos, vincúlalo antes a tu cuenta."),
   account,transfer,shortcut,installHelp,clear,button("Volver al chat",()=>options.close(),"crSend"));
  root.append(options);
  const primary=button("Guardar mi chat",()=>void keep(false),"crKeep crSend");
  const foot=root.querySelector(".crFoot"),feedback=node("div","crDeviceNote");
  feedback.setAttribute("role","status");actions.before(feedback);
  function paint(){
   const kept=!!device.id;
   if(kept)offerInstall();
   clear.hidden=!kept;primary.hidden=kept;
   device.close.textContent=kept?"Volver":"Cerrar chat";
   foot.textContent=kept?"Guardado en este navegador. En un teléfono compartido, usa Opciones para olvidarlo.":"Guárdalo solo en tu dispositivo. Cualquiera que use este navegador podrá abrirlo.";
  }
  async function keep(remove){
   if(primary.disabled)return;
   primary.disabled=more.disabled=device.close.disabled=true;
   feedback.textContent=remove?"Quitando el acceso…":"Guardando tu chat…";
   try{
    await device.change(remove);
    if(remove)return;
    pass=null;paint();
    feedback.textContent="Chat guardado. Vuelve a WhatsELI desde este navegador.";
   }catch(e){
    feedback.textContent=e.message==="storage"?"No se pudo guardar en este navegador. Mantén la pestaña abierta o usa Opciones.":
     "No pudimos comprobar el cambio. Revisa tu conexión y vuelve a intentarlo.";
   }finally{primary.disabled=more.disabled=device.close.disabled=false}
  }
  actions.prepend(primary);actions.append(more);paint();
 }
 let active;
 function clear(){
  const old=active;active=null;
  if(!old)return;
  old.unsub?.unsubscribe();old.close?.();old.box.remove();
 }
 function view(id,db,user,opened){
  if(id==="login"){clear();return}
  if(!db||!user||!["profile","inbox","direct"].includes(id))return;
  const host=by(id==="direct"?"crDirect":id==="profile"?"profile":"chatView");
  if(!host)return;
  const attach=box=>id==="direct"?by("saveSuccess").after(box):id==="profile"?host.prepend(box):by("citaList").before(box);
  if(active?.uid===user.id&&active.db===db){attach(active.box);active.out.hidden=id!=="profile";return}
  clear();
  const box=node("section","crSaved");box.setAttribute("aria-label","Mis chats del salón");
  const uid=user.id,owner=String(user.email||"tu cuenta actual");
  const state={uid,db,box};active=state;
  const valid=()=>active===state;
  const status=node("p","crSavedStatus");status.setAttribute("role","status");
  const list=node("div","crRooms");
  const label=node("label","","Código privado de la cita");
  const code=node("input");code.type="text";code.autocomplete="off";code.autocapitalize="characters";code.spellcheck=false;
  code.maxLength=36;code.placeholder="XXXX-XXXX-XXXX-XXXX";label.append(code);
  const form=node("form"),toggle=button("Tengo un código de cita",()=>{form.hidden=!form.hidden;if(!form.hidden)code.focus()});
  form.hidden=!(id==="profile"||new URLSearchParams(location.search).get("guardar")==="cita");
  const confirm=node("button","crConfirm","Guardar mi chat en esta cuenta");confirm.type="submit";
  const out=button("Salir de esta cuenta",async()=>{
   clear();await db.auth.signOut({scope:"local"});location.reload();
  });state.out=out;out.hidden=id==="inbox";
  form.append(node("p","","Cuenta actual · "+owner),label,node("small","","Usa solo tu propio código. Tu conversación y su foto quedarán vinculadas a esta cuenta. Se cerrará el acceso temporal."),confirm);
  box.append(node("h3","","Mis chats del salón"),list,toggle,form,status,out);attach(box);
  if(id==="profile")box.append(node("small","","Puedes abrir tus citas sin completar el perfil de contactos."));
  const sub=db.auth.onAuthStateChange((_event,session)=>{
   if(valid()&&session?.user?.id!==uid){clear();if(_event!=="INITIAL_SESSION")location.reload()}
  });state.unsub=sub.data.subscription;
  async function call(args){
   if(!valid())throw Error("denied");
   const {data,error}=await db.rpc("eli_cita_mia",args);
   if(!valid()||error?.code==="42501"||error?.code==="PGRST301")throw Error("denied");
   if(error||!data)throw Error("retry");return data;
  }
  function open(rid){
   if(!valid()||state.close)return;
   let key=null,next=0,inflight,stop;
   const modal=node("dialog","citaRoom");modal.setAttribute("aria-label","Chat guardado del salón");
   document.body.append(modal);
   function close(){
    if(!state.close)return;
    state.close=null;stop?.();key=null;modal.close();modal.remove();
   }
   state.close=close;modal.oncancel=e=>{e.preventDefault();close()};modal.showModal();
   async function getKey(){
    if(!valid()||state.close!==close)throw Error("denied");
    if(key&&Date.now()<next)return key;
    inflight??=call({op:"open",room_id:rid}).finally(()=>{inflight=null});
    const result=await inflight;
    if(!valid()||state.close!==close||!result.access)throw Error("denied");
    key=result.access;next=Date.now()+10*60*1000;return key;
   }
   stop=window.eliAbrirCitaGuardada(modal,getKey,close);
  }
  async function refresh(){
   try{
    const rows=await call({op:"list"});list.replaceChildren();
    for(const entry of rows){
     list.append(button(entry.service+" · "+entry.slot+" · "+entry.ref,()=>open(entry.id),"crSavedRow"));
    }
   }catch(e){
    if(!valid())return;
    status.textContent=e.message==="denied"?"Confirma tu correo y vuelve a entrar en tu cuenta.":"No pudimos cargar tus chats. Vuelve a entrar para reintentar.";
   }
  }
  form.onsubmit=async e=>{
   e.preventDefault();if(confirm.disabled)return;
   const pin=code.value.toUpperCase().replace(/[-\s]/g,"");
   if(!/^[A-F0-9]{16}$/.test(pin)){status.textContent="Copia los 16 caracteres del código que recibiste en tu chat.";return}
   confirm.disabled=true;status.textContent="Guardando…";
   try{
    const result=await call({op:"claim",pin});
    if(result.wait){status.textContent="Inténtalo de nuevo en cinco minutos.";return}
    if(!result.id){status.textContent="El código no es válido, se utilizó o caducó. Revisa tus chats guardados o pide otro desde el chat original.";await refresh();return}
    form.hidden=true;code.value="";status.textContent="Chat guardado. Aquí podrás volver a abrirlo.";
    await refresh();open(result.id);
   }catch(e){
    if(valid()){status.textContent=e.message==="denied"?"Confirma tu correo y vuelve a entrar.":"Comprueba tu conexión y revisa tus chats antes de repetir.";await refresh()}
   }finally{confirm.disabled=false}
  };
  if(id==="direct"&&opened){toggle.hidden=true;form.hidden=true;open(opened)}
  void refresh();
 }
 window.eliMisCitas={invite,view,clear,installation};
 window.addEventListener("pagehide",clear);
 window.addEventListener("pageshow",e=>{if(e.persisted&&!by("citaGuest"))location.reload()});
})();
