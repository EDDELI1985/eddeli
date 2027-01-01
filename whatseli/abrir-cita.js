(() => {
 "use strict";
 const site="https://ywkqfmxtceyktovyzhbt.supabase.co", apikey="sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf";
 const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,"0")).join("");
 const secrets=new Map();
 let busy=false;
 function random(){return hex(crypto.getRandomValues(new Uint8Array(32)))}
 async function open(id,issue,studio=false){
  if(busy)return;
  busy=true;
  try{
   const secret=secrets.get(id)||random();
   secrets.set(id,secret);
   const name="eli-booking-chat";
   // Check storage before opening a room. Never put access credentials in a link.
   sessionStorage.setItem(name+"-check","1");
   sessionStorage.removeItem(name+"-check");
   if(studio){
    if(await issue(secret)!==true)throw Error();
   }else{
    const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("cita:"+secret));
    if(await issue(hex(new Uint8Array(hash)))!==true)throw Error();
    const res=await fetch(site+"/functions/v1/eli-booking-entry",{method:"POST",redirect:"error",
      headers:{apikey,"Content-Type":"application/json"},body:JSON.stringify({secret}),signal:AbortSignal.timeout(12000)});
    if(!res.ok||await res.json()!==true)throw Error();
   }
   sessionStorage.setItem(name,secret);
   location.assign("./whatseli/cita.html");
  }finally{busy=false}
 }
 function attach(anchor,id,issue,studio=false){
  const button=document.createElement("button"), note=document.createElement("p");
  button.type="button";button.className="primary";button.textContent="Continuar mi cita con ELI";
  note.setAttribute("role","status");note.textContent="Chat privado con ELI y un operador real, sin crear una cuenta. Acceso por 24 horas desde esta pestaña.";
  anchor.before(button,note);
  button.onclick=async()=>{
   button.disabled=true;note.textContent="Abriendo tu chat privado…";
   try{await open(id,issue,studio)}
   catch{note.textContent="Tu solicitud sigue guardada. No pudimos abrir el chat. Intenta de nuevo o usa WhatsApp."}
   finally{button.disabled=false}
  };
  return ()=>{button.remove();note.remove()};
 }
 window.EliCita={open,attach,random};
})();
