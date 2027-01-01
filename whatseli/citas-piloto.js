(async()=>{
 const get=id=>document.getElementById(id);
 const info=get("info");
 const reset=()=>{get("mount").replaceChildren();get("options").replaceChildren();info.textContent="Acceso exclusivo de la cuenta propietaria. Abre tu bandeja, inicia sesión y regresa aquí."};
 try{
  const db=window.supabase.createClient("https://ywkqfmxtceyktovyzhbt.supabase.co","sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf",{auth:{detectSessionInUrl:false}});
  const user=(await db.auth.getUser()).data.user;
  if(!user)return reset();
  db.auth.onAuthStateChange((_,s)=>{if(s?.user?.id!==user.id)reset()});
  const {data,error}=await db.rpc("eli_cita_piloto");
  if(error||!Array.isArray(data))return reset();
  async function rpc(name,body){
   const r=await fetch("https://zhqgtbbcnycsieqzbpro.supabase.co/rest/v1/rpc/club_eli_prueba_"+name,{
    method:"POST",headers:{apikey:"sb_publishable_d3KzzBG8sXIz_p9YJ1jR4A_2x6xbKJb","Content-Type":"application/json"},
    body:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(9000)});
   if(!r.ok)throw Error("Prueba no disponible.");
   return r.json();
  }
  info.textContent=data.length?"Elige un ejemplo. El formulario ya incluye los datos ficticios.":"No quedan ejemplos nuevos en esta sesión de pruebas.";
  for(const sample of data){
   const button=document.createElement("button");
   button.textContent="Probar con "+sample.nombre;
   button.onclick=()=>{
    get("options").replaceChildren();
    info.textContent="Pulsa «Registrar y hablar con ELI» para probar el acceso de la clienta.";
    const args={p_id:sample.id,p_proof:sample.prueba};
    const hour=({AlbaQA:"09:00",BelaQA:"10:00",ClaraQA:"11:00"})[sample.nombre];
    window.ELIClubBooking.mount(get("mount"),{
     name:sample.nombre,phone:"00000000",
     registerReservation:row=>rpc("registrar",{...args,p_date:row.date,p_time:row.hour,p_service:row.categoryId+"|"+row.service}),
     openChat:()=>EliCita.open(sample.id,t=>rpc("ticket",{...args,p_ticket:t}))
    });
    const sh=get("mount").firstElementChild.shadowRoot;
    sh.querySelector(".eli-book").click();
    const form=sh.querySelector("form");
    const day=new Date(Date.now()+4*86400000);
    if(day.getUTCDay()===1)day.setUTCDate(day.getUTCDate()+1);
    form.elements.date.value=day.toISOString().slice(0,10);form.elements.hour.value=hour;
    for(const f of form.querySelectorAll("input,select"))f.disabled=true;
    sh.querySelector(".eli-booking-nav").hidden=true;
    form.querySelectorAll("button").forEach(b=>{if(!b.textContent.includes("hablar con ELI"))b.hidden=true});
    form.querySelector(".eli-club-choice").hidden=true;
   };
   get("options").append(button);
  }
  addEventListener("pagehide",reset);
  addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
 }catch{reset()}
})();