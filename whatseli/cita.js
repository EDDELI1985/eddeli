(() => {
 "use strict";
 const node=(type,cls="",label="")=>{const el=document.createElement(type);el.className=cls;el.textContent=label;return el};
 function button(label,fn,cls=""){const b=node("button",cls,label);b.type="button";b.onclick=fn;return b}
 const state={eli:"ELI atiende",waiting:"Pendiente de Dairovis",owner:"Dairovis atiende"};
 const site="https://ywkqfmxtceyktovyzhbt.supabase.co", apikey="sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf";
 const storage="eli-booking-chat";
 function room(root,owner,request,exit){
  const title=node("div","crTop",owner?"WhatsEli · Citas":"Eli Beauty Studio · WhatsEli");
  const desc=node("div","crDesc"),log=node("div","crLog"),status=node("div","crStatus");
  log.setAttribute("role","log");status.setAttribute("role","status");
  const actions=node("div","crBar"),form=node("form","crBar"),input=node("textarea");
  input.rows=1;input.maxLength=900;input.placeholder="Escribe tu mensaje";input.setAttribute("aria-label","Mensaje de cita");
  const send=node("button","crSend","Enviar");send.type="submit";
  const close=button(owner?"Volver":"Cerrar chat",()=>{
   if(owner)return exit();
   if(confirm("Se cerrará tu acceso al chat. Tu solicitud de cita seguirá guardada."))void act({finish:true});
  });
  const control=button(owner?"Intervenir":"Hablar con Dairovis",()=>void act(owner?{action:"take"}:{handoff:true,nonce:crypto.randomUUID()}));
  const resume=button("Devolver a ELI",()=>void act({action:"resume"}));
  const retry=button("Volver a intentar",()=>void act());retry.hidden=true;
  control.hidden=resume.hidden=form.hidden=true;actions.append(control,resume,close,retry);form.append(input,send);
  root.replaceChildren(title,desc,log,status,actions,form,node("div","crFoot",owner?
   "Al responder, ELI queda en pausa hasta que le devuelvas el chat.":"Solo tú y el salón. Dairovis puede leer y responder. Acceso temporal en esta pestaña. Cierra el chat en un equipo compartido."));
  let active=true,last=0,tail=Promise.resolve(),pending,timer,locked=false;
  function stop(){active=false;clearTimeout(timer);root.replaceChildren()}
  async function step(args){
   if(!active)return;
   clearTimeout(timer);
   try{
    let data;
    do{
     data=await request({...args,after_n:last});
     if(!active)return;
     if(data.closed)return exit();
     const bottom=log.scrollHeight-log.scrollTop-log.clientHeight<60;
     for(const m of data.messages){
      if(m.n<=last)continue;
      const mine=m.sender===(owner?"owner":"guest");
      const p=node("div","crBubble"+(mine?" crMine":""));
      const time=new Date(m.sent).toLocaleTimeString("es",{hour:"2-digit",minute:"2-digit"});
      p.append(node("small","",({guest:data.name,owner:"Dairovis",eli:"ELI"})[m.sender]+" · "+time),document.createTextNode(m.body));
      log.append(p);last=m.n;
     }
     if(bottom||args.message)log.scrollTop=log.scrollHeight;
     args={};
    }while(data.messages.length===100);
    desc.textContent=[data.name,data.service,data.slot,Number(data.total).toFixed(2)+" CUP",data.expired?"Chat cerrado":state[data.mode],owner?data.source+" · "+data.booking:""].filter(Boolean).join(" · ");
    form.hidden=data.expired;
    control.hidden=data.expired||(owner?data.mode==="owner":data.mode!=="eli");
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
 if(guest){
  let secret,stop;
  function end(){
   stop?.();secret=null;
   try{sessionStorage.removeItem(storage)}catch{}
   const a=node("a","","Volver a EDDELI");a.href="../";
   guest.replaceChildren(node("div","crTop","Eli Beauty Studio · WhatsEli"),node("div","crDesc","El acceso a este chat ha terminado o no está disponible en esta pestaña. Tu solicitud no cambia."),a);
  }
  try{secret=sessionStorage.getItem(storage)}catch{}
  if(!secret)return end();
  stop=room(guest,false,async args=>{
   const res=await fetch(site+"/rest/v1/rpc/eli_cita_guest",{method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),
    headers:{apikey,"Content-Type":"application/json"},body:JSON.stringify({secret,...args})});
   const data=await res.json();
   if(!res.ok)throw Error(data.message==="Acceso no disponible"?"denied":data.message==="Espera un minuto"?"limit":"retry");
   return data;
  },end);
  addEventListener("pagehide",()=>stop?.());
  addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
  return;
 }
 const list=document.getElementById("citaList");if(!list)return;
 let current;
 function clear(){current?.destroy();current=null;list.replaceChildren();list.hidden=true}
 function connect(db,uid,valid){
  if(current?.uid===uid&&current.db===db)return;
  clear();
  let active=true,dialog,stop,timer,loading=false,rows=[],more=false,last="";
  const isLive=()=>active&&valid();
  async function call(args){
   if(!isLive())throw Error("denied");
   const {data,error}=await db.rpc("eli_cita_owner",args);
   if(!isLive()||error?.code==="42501"||error?.code==="PGRST301"){if(active)clear();throw Error("denied")}
   if(error||!data)throw Error("retry");
   return data;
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
   stop=room(dialog,true,args=>call({action:"read",...args,room_id:id}),leave);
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
    const pos=list.scrollTop;
    list.replaceChildren(node("strong","","Chats de citas · Solo tú"));
    for(const row of rows){
     const label=[row.name,row.service,row.slot,row.expired?"Cerrado":state[row.mode],row.unread?row.unread+" sin leer":""].filter(Boolean).join(" · ");
     list.append(button(label,()=>open(row.id),row.mode==="waiting"&&!row.expired?"crPending":""));
    }
    if(more)list.append(button("Ver más citas",()=>void refresh(true)));
    list.hidden=!rows.length;list.scrollTop=pos;
   }catch{if(active){last="";list.hidden=true;list.replaceChildren()}}
   finally{loading=false}
  }
  current={uid,db,destroy(){active=false;clearInterval(timer);leave()}};
  timer=setInterval(()=>{
   if(!isLive())return clear();
   if(!document.hidden&&!list.parentElement.closest("[hidden]"))void refresh();
  },12000);
  void refresh();
 }
 window.eliBookingInbox={connect,clear};
 addEventListener("pagehide",clear);
})();