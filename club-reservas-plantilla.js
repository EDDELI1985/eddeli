/* Plantilla aislada, basada en el respaldo oficial Blogger de 2026-11-30.
   No conectar a producción sin un adaptador EDDELI de registro/validación y pruebas de integración.
   No contiene enlaces al backend de Blogger ni modifica las demás vistas. */
window.ELIClubBooking = (function createBookingTemplate() {
  const catalog = [
    ["unas","💅 Uñas",[["Semipermanente uñas cortas",350],["Semipermanente uñas largas",500],["Semipermanente en pies",500],["Pedicura + Gelish",800],["Acrílicas #1 al #3",1500],["Acrílicas #4 al #6",1800],["Acrílicas #7 al #9",2000],["Acrílicas XXL",2500],["Acripie",1000]]],
    ["pestanas","👁️ Pestañas",[["Lifting",2800],["Retiro",600],["Efecto Clásico",2000],["Efecto Rímel",3000],["Efecto 2D",3600],["Efecto 3D",4000],["Efecto 4D",4600],["Efecto 5D",5000],["Wispy",4800]]],
    ["cejas","✨ Cejas",[["Laminado de Cejas",2000],["Tinte Henna",1800],["Laminado + Tinte",3800],["Perfilación con Cera",600],["Perfilación sin Cera",300]]],
    ["depilacion","🌸 Depilación",[["Axila Femenina",500],["Axila Masculina",700],["Bozo y Barbilla",500],["Bozo y Barbilla Masculina",1000]]],
    ["decoraciones","🎨 Decoraciones",[["Ojo de Gato",500],["Cromado",500],["Gel de Construcción",250],["Relieve",250],["Flores y Piedrería",300]]],
    ["cabello","💇 Cabello",[["Lavado, Secado y Planchado",800],["Solo Planchado",200],["Lavado",200]]],
    ["podologia","🦶 Podología",[["Servicio Completo",700]]],
    ["facial","🧖 Facial",[["Limpieza facial",1000]]]
  ];
  const money = n => new Intl.NumberFormat("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:"always"}).format(n)+" CUP";
  const amounts = price => ({price,discount:Math.round(price*5)/100,total:Math.round(price*95)/100});
  const hours = Array.from({length:9},(_,i)=>String(i+9).padStart(2,"0")+":00");
  const hourLabel = hour => {const h=Number(hour.slice(0,2));return String(h%12||12).padStart(2,"0")+":00 "+(h<12?"AM":"PM");};
  const today = () => new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Havana"}).format(new Date());
  const validDate = (date,min=today()) => {
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<min)return false;
    const d=new Date(date+"T12:00:00Z");
    return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===date&&d.getUTCDay()!==1;
  };
  const dateLabel = value => value.split("-").reverse().join("/");
  function message(row,reminder) {
    return ["✨ *ELI BEAUTY STUDIO*","🎫 *CARNET DE RESERVA*","",
      "🔖 *Código de reserva:* "+row.code,"👤 *Cliente:* "+row.name,"📱 *Teléfono:* "+row.phone,
      "📅 *Fecha:* "+dateLabel(row.date),"🕐 *Hora:* "+hourLabel(row.hour),
      "🏷️ *Categoría:* "+row.category,"👁️ *Servicio:* "+row.service,"",
      "💰 *Precio original:* "+money(row.price),"💸 *Descuento (5 %):* "+money(row.discount),
      "💳 *Total a cobrar:* "+money(row.total),
      ...(reminder?["","🔐 Recuerda escanear tu QR después del pago con nuestra administradora para desbloquear tu próximo sello."]:[])
    ].join("\n");
  }
  function drawReceipt(row) {
    const canvas=document.createElement("canvas");
    canvas.width=840;canvas.height=1040;
    const ctx=canvas.getContext("2d");if(!ctx)throw Error("No se pudo crear el carnet.");
    const rows=[["CÓDIGO DE RESERVA",row.code],["CLIENTE",row.name],["TELÉFONO",row.phone],["FECHA Y HORA",dateLabel(row.date)+" · "+hourLabel(row.hour)],["CATEGORÍA",row.category],["SERVICIO",row.service]];
    ctx.fillStyle="#fff8f4";ctx.fillRect(0,0,840,1040);
    ctx.strokeStyle="#bd9953";ctx.lineWidth=4;ctx.strokeRect(15,15,810,1010);
    ctx.fillStyle="#742641";ctx.fillRect(18,18,804,166);
    ctx.fillStyle="#fff8f4";ctx.textAlign="center";ctx.font="bold 46px Georgia, serif";ctx.fillText("ELI BEAUTY STUDIO",420,96,740);
    ctx.font="bold 25px Arial, sans-serif";ctx.fillText("CARNET DE RESERVA",420,142);
    ctx.textAlign="left";
    rows.forEach(([label,value],index)=>{
      const y=232+index*94;
      ctx.fillStyle="#742641";ctx.font="bold 18px Arial, sans-serif";ctx.fillText(label,62,y);
      ctx.fillStyle="#352028";ctx.font=(index>=4?"bold 35px":"30px")+" Arial, sans-serif";ctx.fillText(value,62,y+39,716);
      ctx.fillStyle="#e5d2a8";ctx.fillRect(62,y+55,716,2);
    });
    ctx.fillStyle="#f9dce1";ctx.fillRect(43,796,754,194);ctx.fillStyle="#742641";ctx.textAlign="center";
    ctx.font="bold 32px Arial, sans-serif";ctx.fillText(money(row.price)+" − 5 % ("+money(row.discount)+")",420,852,706);
    ctx.font="bold 60px Georgia, serif";ctx.fillText("= "+money(row.total),420,927,706);
    ctx.font="bold 23px Arial, sans-serif";ctx.fillText("TOTAL A COBRAR",420,966);
    return canvas;
  }
  function mount(target, options={}) {
    const host=document.createElement("div");host.className="eli-club-booking";
    const shadow=host.attachShadow({mode:"open"});
    shadow.innerHTML=`<style>
      :host{display:block;color:#59464a;font-family:Arial,sans-serif}
      *{box-sizing:border-box}
      .eli-reservas{--rosa:#c77c91;--rosa-oscuro:#a95e76;--dorado:#bd9953;--dorado-claro:#e5d2a8;--texto:#59464a;max-width:600px;margin:20px auto;padding:24px;background:linear-gradient(145deg,#fffaf7,#fceef1);border:1px solid #e9d8bd;border-radius:22px;box-shadow:0 10px 35px rgba(116,76,72,.12);font-family:Arial,sans-serif;color:var(--texto);box-sizing:border-box}
      .eli-header{text-align:center;padding:12px 5px 20px;border-bottom:1px solid var(--dorado-claro);margin-bottom:20px}
      .eli-logo{color:var(--dorado);font-family:Georgia,serif;font-size:30px;margin:5px 0 10px;letter-spacing:1px}
      .eli-subtitulo{color:var(--rosa);font-size:14px;font-weight:bold}
      label{display:block;font-size:13px;font-weight:bold;color:#896a55;margin:14px 0 7px}
      input,select{display:block;width:100%;padding:14px;border:1px solid #e7d5c9;border-radius:11px;background:#fff;color:#59464a;font-size:15px;outline:none}
      input:focus,select:focus{border-color:var(--dorado);box-shadow:0 0 0 3px rgba(189,153,83,.13)}
      input::placeholder{color:#b9a6a5}
      .eli-seccion-titulo{font-family:Georgia,serif;font-size:19px;color:var(--dorado);margin:22px 0 10px}
      .eli-precios{background:linear-gradient(145deg,#fff,#fff8f0);border:1px solid var(--dorado-claro);border-radius:15px;padding:17px;margin-top:22px}
      .eli-precios p{margin:9px 0;font-size:14px}.eli-descuento{color:#82945e}
      .eli-total{border-top:1px solid #eadcc8;padding-top:13px;margin-top:13px;color:var(--rosa);font-family:Georgia,serif;font-size:21px}
      .eli-horario{background:#fff;border:1px solid #eee0d3;border-radius:14px;padding:16px;margin-top:15px;text-align:center;line-height:1.8;font-size:14px;color:#806b60}
      .eli-horario strong{color:var(--dorado)}.status{margin-top:17px;text-align:center;color:#a54f68;font-weight:bold;font-size:14px;line-height:1.5}
      form button{width:100%;padding:16px 12px;background:linear-gradient(135deg,#c78b98,#a95e76);color:white;border:1px solid #d9b47b;border-radius:13px;margin-top:17px;font-size:16px;font-weight:bold;cursor:pointer;box-shadow:0 5px 14px rgba(169,94,118,.22)}
      .receipt button,.receipt a.action{display:block;width:100%;text-align:center;padding:11px;border-radius:9px;background:#742641;color:#fff;font-weight:bold;text-decoration:none;border:0;cursor:pointer;font-size:inherit}
      button:disabled{opacity:.65;cursor:not-allowed}.eli-pie{text-align:center;color:#b49a87;font-family:Georgia,serif;font-size:12px;margin-top:20px}
      .receipt{margin-top:16px;padding:14px;background:#fff8f4;border:1px solid #e5d2a8;border-radius:12px;display:grid;gap:10px}.receipt img{display:block;width:min(100%,340px);height:auto;margin:0 auto}
      [hidden]{display:none!important}@media(max-width:480px){.eli-reservas{padding:17px;margin:12px auto}.eli-logo{font-size:26px}}
      </style><section class="eli-reservas"><header class="eli-header"><h2 class="eli-logo">✧ Eli Beauty Studio ✧</h2><p class="eli-subtitulo">♡ Reserva tu momento de belleza ♡</p><p style="color:#a88b68;font-size:13px">🎁 Reserva online y recibe un 5% de descuento</p></header>
      <form><h3 class="eli-seccion-titulo">Información personal</h3><label for="name">Nombre completo</label><input id="name" name="name" required maxlength="160" autocomplete="name" placeholder="Escribe tu nombre completo"><label for="phone">Teléfono</label><input id="phone" name="phone" type="tel" autocomplete="tel" maxlength="20" required placeholder="Tu número de teléfono">
      <h3 class="eli-seccion-titulo">Elige tu servicio</h3><label for="category">Categoría</label><select id="category" name="category"></select><label for="service">Servicio</label><select id="service" name="service"></select>
      <h3 class="eli-seccion-titulo">Fecha y horario</h3><label for="date">Fecha de tu cita</label><input type="date" id="date" name="date" required><label for="hour">Hora disponible</label><select id="hour" name="hour"></select>
      <div class="eli-precios"><h3 style="font-family:Georgia,serif;color:#bd9953;margin:0 0 15px">✧ Resumen de tu reserva ✧</h3><p>💰 Precio original: <strong id="original"></strong></p><p class="eli-descuento">🎁 Descuento del 5%: <strong id="discount"></strong></p><h3 class="eli-total">Total a pagar: <span id="total"></span></h3></div>
      <div class="eli-horario"><strong>🕒 HORARIO DE ATENCIÓN</strong><br>Martes a Domingo<br>9:00 AM a 5:00 PM<br><span style="color:#b75e73">❌ Lunes cerrado</span></div>
      <div class="status" role="status" aria-live="polite"></div><button type="submit">♡ CONFIRMAR RESERVA POR WHATSAPP ♡</button></form>
      <div class="receipt" hidden role="group" aria-label="Carnet de reserva"></div><p class="eli-pie">Gracias por elegirnos · Eli Beauty Studio</p></section>`;
    target.append(host);
    const q=s=>shadow.querySelector(s), form=q("form"), fields=form.elements, receipt=q(".receipt"), status=q(".status"), submit=q("button");
    let completed=false, pending=null, saved=null;
    const selected=()=>catalog.find(c=>c[0]===fields.category.value);
    const selectedItem=()=>selected()?.[2].find(i=>i[0]===fields.service.value);
    const refresh=()=>{
      const a=amounts(selectedItem()?.[1]||0);
      q("#original").textContent=a.price.toFixed(2)+" CUP";q("#discount").textContent="- "+a.discount.toFixed(2)+" CUP";q("#total").textContent=a.total.toFixed(2)+" CUP";
    };
    const services=()=>{
      fields.service.replaceChildren(...selected()[2].map(item=>new Option(item[0],item[0])));
      refresh();
    };
    fields.category.replaceChildren(...catalog.map(c=>new Option(c[1],c[0])));
    fields.hour.replaceChildren(...hours.map(h=>new Option(hourLabel(h),h)));
    fields.date.min=today();
    fields.name.value=options.name||"";fields.phone.value=options.phone||"";
    fields.category.addEventListener("change",services);
    fields.service.addEventListener("change",refresh);
    fields.date.addEventListener("change",()=>{
      if(fields.date.value&&!validDate(fields.date.value)){status.textContent="Elige una fecha válida. Los lunes estamos cerrados.";fields.date.value="";}
      else status.textContent="";
    });
    services();
    const button=(text,action)=>{
      const b=document.createElement("button");b.type="button";b.textContent=text;b.addEventListener("click",action);return b;
    };
    const link=(text,href)=>{
      const a=document.createElement("a");a.className="action";a.textContent=text;a.href=href;return a;
    };
    function renderReceipt(row) {
      receipt.replaceChildren();
      const png=drawReceipt(row).toDataURL("image/png");
      const image=document.createElement("img");image.src=png;image.alt="Carnet de reserva de "+row.name;
      const help=document.createElement("p");help.textContent="ELI: Tu carnet está listo. Guárdalo para presentarlo en el salón. Tu turno está pendiente de confirmación por el equipo.";
      const wa=link("Enviar cita por WhatsApp","https://wa.me/393509537237?text="+encodeURIComponent(message(row,Boolean(options.isMember))));wa.target="_blank";wa.rel="noopener noreferrer";
      const download=link("Descargar carnet",png);download.download="carnet-eli-"+row.code.replace(/[^A-Za-z0-9-]/g,"")+".png";
      receipt.append(image,help,wa,download);
      if(typeof navigator.share==="function"&&typeof navigator.canShare==="function"){
        receipt.append(button("Compartir carnet",async()=>{
          try{const blob=await (await fetch(png)).blob();const file=new File([blob],download.download,{type:"image/png"});
            if(navigator.canShare({files:[file]}))await navigator.share({files:[file]});else status.textContent="Puedes descargar la imagen del carnet.";
          }catch(error){if(error.name!=="AbortError")status.textContent="Puedes descargar el carnet y compartirlo desde tu teléfono.";}
        }));
      }
      if(!options.isMember&&typeof options.onJoin==="function"){
        const offer=document.createElement("p");offer.textContent="ELI: ¿Quieres completar tu perfil y obtener tu tarjeta de beneficios? Es opcional.";
        receipt.append(offer,button("Sí, quiero mi tarjeta",()=>{wa.href="https://wa.me/393509537237?text="+encodeURIComponent(message(row,true));options.onJoin(row);}));
      }
      receipt.hidden=false;submit.disabled=true;submit.textContent="✓ Reserva registrada";for(const field of fields){if(field!==submit)field.disabled=true;}
    }
    form.addEventListener("submit",async e=>{
      e.preventDefault();if(completed||submit.disabled)return;
      const item=selectedItem(), category=selected(), name=fields.name.value.trim(), phone=fields.phone.value.trim(), date=fields.date.value,hour=fields.hour.value;
      if(!name||!/^[0-9+()\s-]{6,20}$/.test(phone)||phone.replace(/\D/g,"").length<6||!validDate(date)||!hours.includes(hour)||!item){status.textContent="Revisa tus datos, servicio, fecha y horario.";return;}
      if(typeof options.registerReservation!=="function"){status.textContent="La conexión independiente de reservas aún no está configurada. No se ha registrado ninguna cita.";return;}
      const draft={name,phone,date,hour,categoryId:category[0],category:category[1],service:item[0],...amounts(item[1])};
      const fingerprint=JSON.stringify(draft);
      if(pending&&pending.fingerprint!==fingerprint){status.textContent="Existe un intento pendiente. Comprueba con el salón antes de cambiar los datos.";return;}
      pending ||= {fingerprint,id:crypto.randomUUID()};
      submit.disabled=true;status.textContent="Comprobando disponibilidad…";
      try{
        const result=await options.registerReservation({...draft,requestId:pending.id});
        if(!result||typeof result.code!=="string"||!result.code.trim()||result.registered!==true)throw Error("No se pudo confirmar el registro de la solicitud.");
        if(result.price!==draft.price||result.discount!==draft.discount||result.total!==draft.total)throw Error("El servidor devolvió un precio diferente. Comprueba la reserva antes de volver a enviar.");
        saved={...draft,code:result.code};completed=true;
        status.textContent="Solicitud registrada. El turno está pendiente de confirmación.";
        try{renderReceipt(saved);}catch{status.textContent="Solicitud registrada: "+saved.code+". No se pudo crear la imagen. Puedes volver a generarla.";receipt.hidden=false;receipt.append(button("Volver a generar carnet",()=>renderReceipt(saved)));}
      }catch(error){status.textContent=error.message||"No se pudo registrar la cita. Reintenta con los mismos datos.";}
      finally{submit.disabled=completed;}
    });
    return host;
  }
  return {mount,amounts,validDate,hours:[...hours],categoryCount:catalog.length,serviceCount:catalog.reduce((n,c)=>n+c[2].length,0)};
})();
