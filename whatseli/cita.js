(() => {
 "use strict";
 const node=(type,cls="",label="")=>{const el=document.createElement(type);el.className=cls;el.textContent=label;return el};
 function button(label,fn,cls=""){const b=node("button",cls,label);b.type="button";b.onclick=fn;return b}
 const state={eli:"ELI atiende",waiting:"En espera de un operador real",owner:"Operador real en línea"};
 const site="https://ywkqfmxtceyktovyzhbt.supabase.co", apikey="sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf";
 const storage="eli-booking-chat";
 const safeName=name=>String(name||"Clienta").replace(/[\u202a-\u202e\u2066-\u2069\u200e\u200f]/g,"").trim()||"Clienta";
 const initials=name=>safeName(name).split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join("").toLocaleUpperCase("es");
 function paint(el,name,pixels){
  el.textContent=initials(name);
  if(!pixels||pixels.length!==16384)return;
  try{
   const raw=atob(pixels);if(raw.length!==12288)return;
   const canvas=node("canvas");canvas.width=canvas.height=64;
   const ctx=canvas.getContext("2d"),im=ctx.createImageData(64,64);
   for(let i=0,j=0;i<raw.length;i+=3,j+=4){
    im.data[j]=raw.charCodeAt(i);im.data[j+1]=raw.charCodeAt(i+1);im.data[j+2]=raw.charCodeAt(i+2);im.data[j+3]=255;
   }
   ctx.putImageData(im,0,0);el.replaceChildren(canvas);
  }catch{}
 }
 function face(sender,name,pixels){
  const el=node("span","crFace crFace-"+sender);el.setAttribute("aria-hidden","true");
  if(sender==="eli"){
   const img=node("img","crLogo");img.alt="";img.onerror=()=>{img.onerror=null;img.src="../icon.svg"};img.src="./eli-retrato.webp";el.append(img);
  }else if(sender==="owner")el.textContent="O";
  else paint(el,name,pixels);
  return el;
 }
 async function crop(file){
  if(!file||file.size>8*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error();
  const im=await createImageBitmap(file);
  try{
   const c=node("canvas");c.width=c.height=64;
   const ctx=c.getContext("2d",{alpha:false}),side=Math.min(im.width,im.height);
   ctx.fillStyle="#fff";ctx.fillRect(0,0,64,64);ctx.imageSmoothingQuality="high";
   ctx.drawImage(im,(im.width-side)/2,(im.height-side)/2,side,side,0,0,64,64);
   const p=ctx.getImageData(0,0,64,64).data;let raw="";
   for(let i=0;i<p.length;i+=4)raw+=String.fromCharCode(p[i],p[i+1],p[i+2]);
   return btoa(raw);
  }finally{im.close()}
 }
 function room(root,owner,request,exit,photo,saved=false,device=null){
  const badge=face("guest","?"),nameEl=node("bdi","crName"),identity=node("div","crIdentity");
  const editor=node("div","crEdit"),notice=node("div","crNotice");notice.setAttribute("role","status");
  const file=node("input");file.type="file";file.accept="image/jpeg,image/png,image/webp";file.hidden=true;
  const choose=button("Añadir foto",()=>file.click(),"crChoose");
  const remove=button("Quitar foto",null);
  const preview=face("preview","?"),save=button("Guardar foto",null,"crSend");
  const cancel=button("Cancelar",null);
  let name="",rev=0,pixels=null,draft=null,busy=false,loadingRev=0;
  editor.hidden=identity.hidden=remove.hidden=true;
  identity.append(badge,nameEl);
  if(!owner){
   const editButton=button("",()=>file.click(),"crPhotoButton");
   editButton.setAttribute("aria-label","Elegir foto de perfil");editButton.append(badge,node("span","crCamera"));
   identity.prepend(editButton);identity.append(file,choose,remove);
   editor.append(preview,node("span","","Solo tú y el operador real verán tu foto en este chat."),save,cancel);
   remove.onclick=()=>{if(confirm("¿Quitar tu foto de este chat?"))void update("remove")};
   save.onclick=()=>void update("save");
   cancel.onclick=resetPhoto;
   file.onchange=async()=>{
    const f=file.files[0];file.value="";if(!f||busy)return;
    resetPhoto();
    try{
     draft=await crop(f);if(!active)return;
     paint(preview,name,draft);editor.hidden=false;choose.disabled=remove.disabled=editButton.disabled=true;
     save.focus();
    }catch{notice.textContent="Elige una imagen JPG, PNG o WebP de hasta 8 MB."}
   };
   function resetPhoto(){
    draft=null;editor.hidden=true;preview.replaceChildren();choose.disabled=remove.disabled=editButton.disabled=false;notice.textContent="";
   }
   async function update(op){
    if(!active||busy)return;
    busy=save.disabled=cancel.disabled=choose.disabled=remove.disabled=editButton.disabled=true;
    notice.textContent="Guardando…";
    try{
     const img=await photo({op,...(op==="save"?{pixels:draft}:{})});
     if(!active)return;
     loadingRev=0;showPhoto(img.rev,img.rev?draft:null);resetPhoto();
     notice.textContent=img.rev?"Foto guardada":"Foto eliminada";
    }catch(e){
     if(e.message==="denied")return exit();
     notice.textContent=e.message==="quota"?"Has alcanzado el límite de cambios de foto.":"No pudimos actualizar la foto. Inténtalo otra vez.";
    }finally{
     busy=save.disabled=cancel.disabled=false;choose.disabled=remove.disabled=editButton.disabled=!!draft;
    }
   }
  }
  function showPhoto(v,img){
   rev=v;pixels=img;
   for(const el of root.querySelectorAll(".crFace-guest"))paint(el,name,pixels);
   choose.textContent=v?"Cambiar foto":"Añadir foto";remove.hidden=!v;
  }
  function syncPhoto(data){
   if(!name){
    name=safeName(data.name);nameEl.textContent=name;identity.hidden=false;
    if(device?.id)title.textContent="¡Hola, "+name.split(/\s+/)[0]+"! · Tu cita en WhatsELI";
    paint(badge,name);
   }
   const v=data.avatar_rev||0;
   if(busy)return;
   if(v===rev){loadingRev=0;return}
   if(v===loadingRev&&v)return;
   if(!v){loadingRev=0;showPhoto(0,null);return}
   loadingRev=v;
   if(rev)showPhoto(0,null);
   photo({op:"read"}).then(img=>{
    if(active&&loadingRev===v&&!busy&&img.rev===v)showPhoto(v,img.pixels);
   }).catch(e=>{if(active&&e.message==="denied")exit()}).finally(()=>{if(loadingRev===v)loadingRev=0});
  }
  const title=node("div","crTop",owner?"WhatsEli · Citas":"Eli Beauty Studio · WhatsEli");
  const desc=node("div","crDesc"),log=node("div","crLog"),status=node("div","crStatus");
  log.setAttribute("role","log");status.setAttribute("role","status");
  const actions=node("div","crBar"),form=node("form","crBar"),input=node("textarea");
  input.rows=1;input.maxLength=900;input.placeholder="Escribe tu mensaje";input.setAttribute("aria-label","Mensaje de cita");
  const send=node("button","crSend","Enviar");send.type="submit";
  const close=button(owner||saved?"Volver":"Cerrar chat",()=>{
   if(owner||saved)return exit();
   if(device?.id){location.assign("./?inicio=1");return}
   if(confirm("Se cerrará tu acceso al chat. Tu solicitud de cita seguirá guardada."))void act({finish:true});
  });
  const control=button(owner?"Intervenir":"Hablar con un operador real",()=>void act(owner?{action:"take"}:{handoff:true,nonce:crypto.randomUUID()}));
  const resume=button("Devolver a ELI",()=>void act({action:"resume"}));
  const back=button("Volver a ELI",()=>void act({message:"Quiero volver a ELI.",nonce:crypto.randomUUID()}));back.hidden=true;
  const retry=button("Volver a intentar",()=>void act());retry.hidden=true;
  control.hidden=resume.hidden=form.hidden=true;actions.append(control,back,resume,close,retry);form.append(input,send);
  root.replaceChildren(title,identity,editor,notice,desc,log,status,actions,form,node("div","crFoot",owner?
   "Al responder, ELI queda en pausa hasta que le devuelvas el chat.":saved?"Chat guardado en tu cuenta. Solo tú y el salón podéis leerlo.":"Solo tú y el salón. Acceso temporal en esta pestaña. Cierra el chat en un equipo compartido."));
  let automatic=false,active=true,last=0,tail=Promise.resolve(),pending,timer,locked=false;
  if(device){
   device.close=close;
   device.change=remove=>{
    // Serialize a rotation with reads and sends, including the first sync.
    const action=tail.then(async()=>{
     if(!active)throw Error("denied");
     const result=await device.rotate(remove);
     device.id=result.id;
    });
    tail=action.catch(()=>{});
    return action;
   };
  }
  function stop(){active=false;clearTimeout(timer);root.replaceChildren()}
  async function step(args){
   if(!active)return;
   clearTimeout(timer);
   try{
    let data;
    do{
     const ai=automatic&&!!args.message;
     if(ai)status.textContent="ELI está escribiendo…";
     data=await request({...args,after_n:last},ai);
     if(!active)return;
     if(data.closed)return exit();
     syncPhoto(data);
     const bottom=log.scrollHeight-log.scrollTop-log.clientHeight<60;
     for(const m of data.messages){
      if(m.n<=last)continue;
      const mine=m.sender===(owner?"owner":"guest");
      const p=node("div","crBubble"+(mine?" crMine":""));
      const time=new Date(m.sent).toLocaleTimeString("es",{hour:"2-digit",minute:"2-digit"});
      const author=node("small","crAuthor");
      const label={guest:name+(owner?" · Clienta":" · Tú"),owner:"Operador real · Salón",eli:"ELI · Asistente virtual"}[m.sender];
      author.append(face(m.sender,name,pixels),node("bdi","",label+" · "+time));
      const body=m.sender==="eli"?m.body
       .replace(" Si quieres una recomendación más detallada, puedes activar la IA opcional y volver a preguntar.","")
       .replace("Para otras preguntas puedes activar la IA opcional o hablar con un operador real.","También puedes hablar con un operador real."):m.body;
      p.append(author,document.createTextNode(body));
      log.append(p);last=m.n;
     }
     if(!owner&&!saved&&last&&!root.querySelector('.crKeep')&&device&&data.source==="club"&&!data.expired&&window.eliMisCitas){
      window.eliMisCitas.invite(root,log,actions,face("eli"),()=>guestRpc("eli_cita_pase",{}),device);
     }
     if(bottom||args.message)log.scrollTop=log.scrollHeight;
     args={};
    }while(data.messages.length===100);
    desc.textContent=[data.service,data.slot,Number(data.total).toFixed(2)+" CUP",data.expired?"Chat cerrado":state[data.mode],owner?data.source+" · Cita "+data.booking.slice(0,8).toUpperCase():""].filter(Boolean).join(" · ");
    form.hidden=data.expired;
    control.hidden=data.expired||(owner?data.mode==="owner":data.mode!=="eli");
    back.hidden=owner||data.expired||data.mode!=="waiting";
    automatic=!owner&&!data.expired&&data.mode==="eli";
    resume.hidden=!owner||data.expired||data.mode==="eli";
    status.textContent="";retry.hidden=true;
    if(!data.expired)timer=setTimeout(()=>{if(!document.hidden)void act()},owner?4800:6500);
    return true;
   }catch(e){
    if(!active)return;
    if(e.message==="denied"){exit();return}
    status.textContent=e.message==="limit"?"Espera un minuto antes de enviar más mensajes.":"No pudimos actualizar el chat. Tu cita sigue guardada.";
    retry.hidden=false;
   }
  }
  function act(args={}){
   if(!active)return;
   tail=tail.then(()=>step(args));return tail;
  }
  form.onsubmit=async ev=>{
   ev.preventDefault();const message=input.value.trim();if(!message||locked)return;
   if(pending?.message!==message)pending={message,nonce:crypto.randomUUID()};
   send.disabled=locked=true;
   const ok=await act({...pending,...(owner?{action:"send"}:{})});
   if(ok){if(input.value.trim()===message)input.value="";pending=null}
   send.disabled=locked=false;
  };
  function visible(){if(!document.hidden&&active)void act()}
  document.addEventListener("visibilitychange",visible);
  void act();
  return ()=>{stop();document.removeEventListener("visibilitychange",visible)};
 }
 const guest=document.getElementById("citaGuest");
 let guestRpc;
 function transport(getSecret){
  async function rpc(path,args){
   const secret=await getSecret();
   const res=await fetch(site+"/rest/v1/rpc/"+path,{method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),
    headers:{apikey,"Content-Type":"application/json"},body:JSON.stringify({secret,...args})});
   const data=await res.json();
   if(!res.ok)throw Error(data.message==="Acceso no disponible"?"denied":data.message==="Espera un minuto"?"limit":data.message==="Límite de fotos"?"quota":"retry");
   return data;
  }
  async function sendTurn(args,ai){
   if(ai){
    const secret=await getSecret();
    try{
     const res=await fetch(site+"/functions/v1/eli-citas-dialogo",{method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(13000),
      headers:{apikey,"Content-Type":"application/json"},body:JSON.stringify({secret,...args,channel:"salon"})});
     if(res.ok){const result=await res.json();if(result.data?.messages)return result.data}
    }catch{}
   }
   return rpc("eli_cita_guest",args);
  }
  return {rpc,sendTurn};
 }
 if(guest){
  let current,stop,leaving=false;
  const local=window.eliDispositivo;
  async function change(secret,nueva,olvidar){
   const res=await fetch(site+"/rest/v1/rpc/eli_cita_recordar",{method:"POST",cache:"no-store",redirect:"error",
    signal:AbortSignal.timeout(20000),headers:{apikey,"Content-Type":"application/json"},
    body:JSON.stringify({secret,nueva,olvidar})});
   if(!res.ok)throw Error("retry");
   const value=await res.json();
   if(typeof value!=="boolean")throw Error("retry");
   return value;
  }
  async function end(){
   stop?.();
   if(current?.id)try{await local.forgetLocal(current.id)}catch{}
   if(leaving)return;
   try{if(current?.secret&&sessionStorage.getItem(storage)===current.secret)sessionStorage.removeItem(storage)}catch{}
   const a=node("a","","Volver a EDDELI");a.href="../";
   const linked=node("a","crSend","Abrir mis chats en WhatsELI");linked.href="./?guardar=cita";
   guest.replaceChildren(node("div","crTop","Eli Beauty Studio · WhatsEli"),node("div","crDesc","El acceso a este chat ha terminado o no está disponible en esta pestaña. Tu solicitud no cambia. Si ya guardaste tu chat o tienes un código, abre WhatsELI."),linked,a);
   try{if((await local.choices()).length)guest.append(button("Abrir otra cita guardada",()=>location.reload()))}catch{}
  }
  async function start(){
   guest.replaceChildren(node("div","crTop","Eli Beauty Studio · WhatsELI"),node("div","crDesc","Abriendo tu chat…"));
   try{
    if(!local){
     const key=sessionStorage.getItem(storage);
     if(!key)throw Error("retry");
     current={secret:key};
    }else current=await local.open(change);
   }catch(e){
    if(e.message==="denied")return end();
    const account=node("a","","Abrir WhatsELI");account.href="./?inicio=1";
    guest.replaceChildren(node("div","crDesc","No pudimos abrir tu chat. Comprueba tu conexión y vuelve a intentarlo."),
     button("Volver a intentar",()=>void start(),"crSend"),account);
    return;
   }
   if(leaving)return;
   if(!current)return end();
   try{
    const channel=new BroadcastChannel("eli-citas-olvidadas");
    channel.onmessage=event=>{
     if(current?.id&&event.data===current.id){stop?.();location.replace("./?inicio=1")}
    };
    addEventListener("pagehide",()=>channel.close(),{once:true});
   }catch{}
   const device={id:current.id,async rotate(remove){
    if(!local)throw Error("storage");
    if(remove){
     current=await local.forget(current,change);
     stop?.();location.replace("./?inicio=1");
    }else current=await local.save(current.secret,change);
    return current;
   }};
   const {rpc,sendTurn}=transport(()=>current.secret);guestRpc=rpc;
   stop=room(guest,false,sendTurn,end,args=>rpc("eli_cita_foto",args),false,device);
  }
  void start();
  addEventListener("pagehide",()=>{leaving=true;stop?.()});
  addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
  return;
 }
 window.eliAbrirCitaGuardada=(root,key,exit)=>{
  const {rpc,sendTurn}=transport(key);
  return room(root,false,sendTurn,exit,args=>rpc("eli_cita_foto",args),true);
 };
 if(document.getElementById("crDirect")){
  window.eliGuardarDirecto?.(site,apikey,storage);return;
 }
 const list=document.getElementById("citaList");if(!list)return;
 let current;
 function clear(){current?.destroy();current=null;list.replaceChildren();list.hidden=true}
 function connect(db,uid,valid){
  if(current?.uid===uid&&current.db===db)return;
  clear();
  let active=true,dialog,stop,timer,loading=false,rows=[],more=false,last="";
  const isLive=()=>active&&valid();
  const photos=new Map();
  async function call(args,method="eli_cita_owner"){
   if(!isLive())throw Error("denied");
   const {data,error}=await db.rpc(method,args);
   if(!isLive()||error?.code==="42501"||error?.code==="PGRST301"){if(active)clear();throw Error("denied")}
   if(error||!data)throw Error("retry");
   return data;
  }
  async function readPhoto(id){
   const img=await call({room_id:id},"eli_cita_foto_owner");
   if(isLive()&&img.rev)photos.set(id,img);else photos.delete(id);
   return img;
  }
  function leave(){
   stop?.();stop=null;
   const old=dialog;dialog=null;old?.close();old?.remove();
   if(active)void refresh();
  }
  function open(id){
   if(dialog||!isLive())return;
   dialog=node("dialog","citaRoom");dialog.setAttribute("aria-label","Atender cita");document.body.append(dialog);
   dialog.oncancel=e=>{e.preventDefault();leave()};dialog.showModal();
   stop=room(dialog,true,args=>call({action:"read",...args,room_id:id}),leave,()=>readPhoto(id));
  }
  async function refresh(next=false){
   if(!isLive()||dialog||loading)return;
   loading=true;
   try{
    const prev=rows.at(-1),page=await call(next&&prev?{before_time:prev.updated,before_id:prev.id}:{action:"list"});
    if(!isLive())return;
    if(next)rows.push(...page);
    else if(rows.length>50)rows=[...page,...rows.filter(x=>!page.some(y=>y.id===x.id))];
    else rows=page;
    if(next||rows.length<=50)more=page.length===50;
    const sig=JSON.stringify(rows);
    if(sig===last)return;last=sig;
    for(const id of photos.keys())if(!rows.some(row=>row.id===id&&row.avatar_rev===photos.get(id).rev))photos.delete(id);
    const pos=list.scrollTop;
    list.replaceChildren(node("strong","","Chats de citas · Solo tú"));
    for(const row of rows){
     const label=[row.service,row.slot,row.expired?"Cerrado":state[row.mode],row.unread?row.unread+" sin leer":""].filter(Boolean).join(" · ");
     const item=button("",()=>open(row.id),"crItem"+(row.mode==="waiting"&&!row.expired?" crPending":""));
     const pic=face("guest",row.name),summary=node("span","crSummary");
     summary.append(node("bdi","crName",safeName(row.name)),node("span","crDetail",label));
     if(row.ref)summary.append(node("span","crRef","Cita "+row.ref.toUpperCase()));
     item.append(pic,summary);list.append(item);
     if(row.avatar_rev){
      const cached=photos.get(row.id);
      if(cached?.rev===row.avatar_rev)paint(pic,row.name,cached.pixels);
      else readPhoto(row.id).then(img=>{
       if(isLive()&&pic.isConnected&&img.rev===row.avatar_rev)paint(pic,row.name,img.pixels);
      }).catch(()=>{last=""});
     }
    }
    if(more)list.append(button("Ver más citas",()=>void refresh(true)));
    list.hidden=!rows.length;list.scrollTop=pos;
   }catch{if(active){last="";list.hidden=true;list.replaceChildren()}}
   finally{loading=false}
  }
  current={uid,db,destroy(){active=false;photos.clear();clearInterval(timer);leave()}};
  timer=setInterval(()=>{
   if(!isLive())return clear();
   if(!document.hidden&&!list.parentElement.closest("[hidden]"))void refresh();
  },12000);
  void refresh();
 }
 window.eliBookingInbox={connect,clear};
 addEventListener("pagehide",clear);
})();
