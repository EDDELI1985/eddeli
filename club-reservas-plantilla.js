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
  const salonWhatsApp = text => "https://wa.me/393509537237?text="+encodeURIComponent(text);
  function message(row,reminder) {
    return ["✨ *ELI BEAUTY STUDIO*","🎫 *CARNET DE RESERVA*","",
      "🔖 *Código de reserva:* "+row.code,"👤 *Cliente:* "+row.name,"📱 *Teléfono:* "+row.phone,
      "📅 *Fecha:* "+dateLabel(row.date),"🕐 *Hora:* "+hourLabel(row.hour),
      "🏷️ *Categoría:* "+row.category,"👁️ *Servicio:* "+row.service,"",
      "💰 *Precio original:* "+money(row.price),"💸 *Descuento (5 %):* "+money(row.discount),
      "💳 *Total a cobrar:* "+money(row.total),
      ...(row.wantsClubGroup?["","🌟 Quiero solicitar acceso al grupo de WhatsApp del Club de Fans ELI."]:[]),
      ...(reminder?["","🔐 Escanea el QR del salón el día de tu cita para acreditar tu próximo sello."]:[])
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
  const artwork = {
  "hero": "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEh4Lnu4pikOyGjvp_-1g3gs1hKodLu3k_6nUO_ZDpg4OEbuixLjdpy6vzLC5MjLpfz_Nov1XzKYs2YDGUA6eLRFGQAcDfkYIdbo2SgFu6HXoFpvtoJ6-yb7cgWGdUtAZBUX0dRmzvhyphenhyphenMSjs9B-5H9hhtZf_0tEJPBuWdDFVWznQw5coKExvjQGm2ha1fzE/s1600/portada-eli.jpg",
  "categories": "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEie-jJJ0ICtAtSsahMVuP7j8SaYNA4incZOzu2B182y0K4ss6BYNh5b04H82SFJgXUbdApqaqTIuKhMYzGNtnh1Ro5mkiZMJDW4qZdy6IoK1qM6Bzkwus7Uq5h22OaOlLLcDAVQgYzFm9xvapnzG3fFApiPRDgjaLHiYlP00IZqq5jIU-qV2scBql97PW4/s1600/categorias.jpg",
  "nails": "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhJOJTKnfRu6EgEqOx6JU4U2X7qkhAgKrV3PrXGcpNjlsAChBzxTtVfRl6wScxA4g7WphccoE_dS3Ia-qqzt2D1i-RlbEIyPkuSajG9SbRxYOYUuw9rw2jHSDrYMSajlQ1uXbAZB6XDhkVatD-R4hOxGqDeYSYyuadxwntY6Vt0AtOH6CKDWO5JATCA-IA/s1600/unas.jpg",
  "lashes": "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgODoF7b_4eA4pqdpo2D51oQ7NKBNAhNPjGsH08APuqqdOQXPM6LMVagfT1H3NL-2r5FsWmfMFHjcPh5LLxir16YDQ8iAOvBEdto6mLttl0KB5tJMdUAAs1qZJ29O9ASheYL8Hkp3MNMe6wreRHrf_VUpviX6eEIDpyOdCVhyphenhyphen2mQQNq0bjyjCtpyYlUYqU/s1600/pestanas.jpg",
  "brows": "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgZz0q8W7BlWwmiGb_ItxH7oW2FEtFdc1FfzH7aFwC-sraFRHiMeaGQePSJJ_D11RCMgSkh7VGUWI79fs4wTBaAasKA0DxO8lAVxum26LPpixpGKCDpZiZh_6CSt7g1SKQ-p7FH7Im7Z7Q4m8Vg-yDLllX1Hcp4j8Cmu6M95m5ADdThEaO6QbtV8rI41u8/s1600/cejas-depilacion.jpg",
  "other": "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhZ9Jw8UQtc4KHqGvSh4mJNHgsEEQ52aOCrc6rzPBf4-BFn3L5sHTjqpOqhP5xBdXFcQX-9O7fWVM9GworJgzwLqxX9qazs1OvJcdJx3yr0JtwAWl3uFcLwemnkjdQPwE4pDHy02ufkSFmOuki7FUlhBdchXaC5s9ZwX8L3nsM1AtfiOb2bg_z9U_Y1Vo4/s1600/otros.jpg"
};
  function insertGallery(root,form,choose,artwork,catalog,money,chatSubmit) {
  const d=root.ownerDocument||document;
  const make=(tag,cls,text)=>{const el=d.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
  const action=(cls,text,fn)=>{const el=make("button",cls,text);el.type="button";el.addEventListener("click",fn);return el;};
  const style=make("style");
  style.textContent=`
    .eli-gallery{width:min(100%,880px);margin:0 auto;padding:0 0 26px;color:#62152e;font:1rem/1.4 system-ui,sans-serif;text-align:center}
    .eli-gallery [hidden]{display:none!important}
    .eli-gallery h1{color:#67152c;font:700 clamp(2rem,7vw,3.65rem)/1.06 Georgia,serif;letter-spacing:-.035em;margin:0}
    .eli-gallery .eli-caption{color:#731e36;font:italic clamp(1rem,3.5vw,1.35rem)/1.35 Georgia,serif;margin:.45rem 0 1rem}
    .eli-gallery .eli-cover{display:block;width:100%;height:auto;border-radius:14px;border:1px solid #d9b475;box-sizing:border-box;max-width:700px;margin:0 auto}
    .eli-gallery .eli-gallery-title{display:flex;align-items:center;justify-content:center;gap:14px;margin:20px 0 14px;font:700 clamp(1.75rem,5.5vw,2.7rem)/1.14 Georgia,serif;color:#67152c}
    .eli-gallery-title::before,.eli-gallery-title::after{content:'';height:1px;background:#c19552;flex:1;max-width:160px}
    .eli-gallery .eli-families{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start}
    .eli-gallery button.eli-family{display:block;width:100%;padding:0;margin:0;overflow:hidden;border:1px solid #c19552;border-radius:12px;background:#f8dfd8;cursor:pointer;text-align:left;box-shadow:none}
    .eli-gallery .eli-photo{display:block;width:100%;aspect-ratio:5/3;background-color:#f3d5cd;background-image:var(--eli-foto);background-size:var(--eli-tamano);background-position:var(--eli-pos);background-repeat:no-repeat;position:relative;overflow:hidden}
    .eli-gallery .eli-family-label{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:8px 10px;color:#69162e;font:700 clamp(.9rem,3.8vw,1.19rem)/1.2 Georgia,serif;text-align:left;overflow-wrap:anywhere}
    .eli-gallery .eli-family-label::after{content:'›';font:700 1.3em/1 system-ui,sans-serif}
    .eli-gallery .eli-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,142px),1fr));gap:8px;padding:14px 0;text-align:center}
    .eli-gallery button.eli-option{display:block;width:100%;height:100%;min-width:0;margin:0;padding:0;overflow:hidden;border:1px solid #e5c4aa;border-radius:8px;background:#fff9f4;color:#631a2d;font:inherit;font-size:.92rem;line-height:1.23;box-shadow:none;cursor:pointer}
    .eli-gallery .eli-option:hover{background:#fce5e8}
    .eli-gallery .eli-option-name{display:block;padding:7px 5px 2px;font-weight:600;overflow-wrap:anywhere}
    .eli-gallery .eli-option-price{display:block;padding:3px 5px;color:#631a2d}
    .eli-gallery .eli-option-action{display:block;padding:0 5px 8px;color:#7f2341;font-size:.82em;font-weight:700}
    .eli-gallery button.eli-back,.eli-gallery button.eli-book{display:inline-block;width:auto;min-height:44px;padding:8px 14px;margin:8px 0;border:1px solid #ab7426;border-radius:999px;background:#85163f;color:#fff7ed;font:700 .95rem/1.25 system-ui,sans-serif;cursor:pointer;box-shadow:none}
    .eli-gallery button.eli-book{display:block;width:min(100%,580px);margin:14px auto 16px;font:700 clamp(1.05rem,3.8vw,1.32rem)/1.3 Georgia,serif}
    .eli-gallery button.eli-whatseli,.eli-reservas form button.eli-whatseli{background:#11564c;color:white;border:1px solid #d6b669;min-height:48px;display:block;width:min(100%,580px);font:700 1.1rem/1.35 system-ui,sans-serif;padding:12px 15px;margin:12px auto;border-radius:26px;cursor:pointer}
    .eli-gallery button.eli-whatseli:hover,.eli-reservas form button.eli-whatseli:hover{background:#0b433b}
    .eli-reservas form .eli-chat-info,.eli-gallery .eli-chat-info{font:500 .92rem/1.4 system-ui,sans-serif;color:#28534c;text-align:center;margin:8px auto 10px;overflow-wrap:anywhere}
    .eli-reservas form button.eli-whatseli:disabled{opacity:.6;cursor:wait}
    .eli-gallery button:focus-visible{outline:3px solid #821d42;outline-offset:-3px}
    .eli-gallery .eli-detail-header{display:flex;align-items:center;gap:10px 16px;flex-wrap:wrap;text-align:left}
    .eli-gallery .eli-detail-header h2{margin:0;color:#67152c;font:700 clamp(1.4rem,5vw,2rem)/1.18 Georgia,serif}
    @media(prefers-reduced-motion:no-preference){.eli-gallery .eli-family>.eli-photo::after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(112deg,transparent 25%,rgba(224,156,48,.18) 40%,rgba(255,212,115,.60) 49%,rgba(255,244,202,.68) 52%,rgba(241,177,72,.26) 58%,transparent 72%);animation:eli-gallery-gold 5s ease-out infinite both;animation-delay:var(--eli-retraso-dorado,0ms)}@keyframes eli-gallery-gold{0%{transform:translateX(-120%);opacity:0}4%,11%{opacity:1}17%,100%{transform:translateX(120%);opacity:0}}}
  `;
  const main=make("section","eli-gallery"), home=make("section","eli-home"), detail=make("section","eli-detail"), bookingNav=make("div","eli-booking-nav");
  const title=make("h1","","Eli Beauty Studio"), caption=make("p","eli-caption","Cabello, uñas y estética");
  const hero=make("img","eli-cover");hero.src=artwork.hero;hero.alt="La dueña de Eli Beauty Studio junto al letrero dorado original del salón";hero.width=1080;hero.height=867;hero.decoding="async";
  const familyGrid=make("div","eli-families"), detailTitle=make("h2"), detailGrid=make("div","eli-options");
  let activeCategory=null, selectedButton=null, previousButton=null;
  const focus=el=>el?.focus({preventScroll:true});
  const focusView=el=>{el.tabIndex=-1;focus(el);};
  function show(view) {
    home.hidden=view!=="home";detail.hidden=view!=="detail";bookingNav.hidden=view!=="booking";form.hidden=view!=="booking";
  }
  function openBooking(category,service,button){
    previousButton=button;
    if(category)choose(category,service);
    show("booking");focusView(bookingNav);
  }
  const header=make("div","eli-detail-header");
  const back=action("eli-back","← Atrás",()=>{show("home");focus(selectedButton);});
  header.append(back,detailTitle);detail.append(header,detailGrid);
  bookingNav.append(action("eli-back","← Atrás",()=>{show(activeCategory?"detail":"home");focus(previousButton);}));
  function photo(src,cols,rows,position,delay=0){
    const p=make("span","eli-photo");p.setAttribute("aria-hidden","true");p.style.setProperty("--eli-foto","url("+JSON.stringify(src)+")");p.style.setProperty("--eli-tamano",100*cols+"% "+100*rows+"%");
    p.style.setProperty("--eli-pos",(cols>1?position%cols/(cols-1)*100:0)+"% "+(rows>1?Math.floor(position/cols)/(rows-1)*100:0)+"%");
    p.style.setProperty("--eli-retraso-dorado",delay+"ms");return p;
  }
  const spriteRules={unas:["nails",3,3,0],pestanas:["lashes",3,3,0],cejas:["brows",3,3,0],depilacion:["brows",3,3,5],decoraciones:["other",2,5,0],cabello:["other",2,5,5],podologia:["other",2,5,8],facial:["other",2,5,9]};
  const cleanLabel=label=>label.replace(/^[^\p{L}]+/u,"");
  catalog.forEach((cat,index)=>{
    const [id,label,items]=cat, name=cleanLabel(label);
    const family=action("eli-family","",()=>{
      activeCategory=id;selectedButton=family;detailTitle.textContent=name;detailGrid.replaceChildren();
      const [asset,cols,rows,offset]=spriteRules[id];
      items.forEach(([service,price],i)=>{
        const option=action("eli-option","",()=>openBooking(id,service,option));
        option.setAttribute("aria-label","Pedir cita: "+service+", "+money(price));
        option.append(photo(artwork[asset],cols,rows,offset+i),make("span","eli-option-name",service),make("span","eli-option-price",money(price)),make("span","eli-option-action","Pedir cita"));
        detailGrid.append(option);
      });
      show("detail");focusView(detailTitle);
    });
    family.setAttribute("aria-label","Ver servicios de "+name);
    family.append(photo(artwork.categories,2,4,index,index*360),make("span","eli-family-label",name));familyGrid.append(family);
  });
  const direct=action("eli-book","Reservar citas",()=>{activeCategory=null;openBooking(null,null,direct);});
  home.append(title,caption,hero,direct,make("h2","eli-gallery-title","Servicios"),familyGrid);
  if(chatSubmit){
    const chat=action("eli-whatseli","Reservar con WhatsEli",()=>{
      activeCategory=null;openBooking(null,null,chat);
    });
    const hint=make("p","eli-chat-info","Completa tus datos y pulsa «Registrar y hablar con ELI» para abrir el chat del salón.");
    caption.after(chat);
    bookingNav.append(hint);
  }
  main.append(home,detail,bookingNav);root.insertBefore(style,form);root.insertBefore(main,form);show("home");
  return {show,home,detail,bookingNav};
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
      .eli-club-choice{display:flex;align-items:flex-start;gap:.65rem;margin:16px 0;padding:12px;border:1px solid #e5d2a8;border-radius:12px;background:#fff8f4}
      .eli-club-choice input{width:1.15rem;height:1.15rem;flex:none;margin:.05rem 0 0;padding:0;accent-color:#742641}
      .eli-club-choice small{display:block;margin-top:.35rem;font-weight:400;color:#634d54}
      .receipt a.eli-club-whatsapp{background:#1b6149}
      .eli-seccion-titulo{font-family:Georgia,serif;font-size:19px;color:var(--dorado);margin:22px 0 10px}
      .eli-precios{background:linear-gradient(145deg,#fff,#fff8f0);border:1px solid var(--dorado-claro);border-radius:15px;padding:17px;margin-top:22px}
      .eli-precios p{margin:9px 0;font-size:14px}.eli-descuento{color:#82945e}
      .eli-total{border-top:1px solid #eadcc8;padding-top:13px;margin-top:13px;color:var(--rosa);font-family:Georgia,serif;font-size:21px}
      .eli-horario{background:#fff;border:1px solid #eee0d3;border-radius:14px;padding:16px;margin-top:15px;text-align:center;line-height:1.8;font-size:14px;color:#806b60}
      .eli-horario strong{color:var(--dorado)}.status{margin-top:17px;text-align:center;color:#a54f68;font-weight:bold;font-size:14px;line-height:1.5}
      form button{width:100%;padding:16px 12px;background:linear-gradient(135deg,#c78b98,#a95e76);color:white;border:1px solid #d9b47b;border-radius:13px;margin-top:17px;font-size:16px;font-weight:bold;cursor:pointer;box-shadow:0 5px 14px rgba(169,94,118,.22)}
      .receipt button,.receipt a.action{display:block;width:100%;text-align:center;padding:11px;border-radius:9px;background:#742641;color:#fff;font-weight:bold;text-decoration:none;border:0;cursor:pointer;font-size:inherit;white-space:normal;overflow-wrap:anywhere;min-width:0}
      button:disabled{opacity:.65;cursor:not-allowed}.eli-pie{text-align:center;color:#b49a87;font-family:Georgia,serif;font-size:12px;margin-top:20px}
      .receipt{margin-top:16px;padding:14px;background:#fff8f4;border:1px solid #e5d2a8;border-radius:12px;display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:10px;overflow-wrap:anywhere}.receipt-actions{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:10px}.receipt img{display:block;width:min(100%,340px);height:auto;margin:0 auto}.receipt h3,.receipt p{margin:0}.receipt .status:empty{display:none}.receipt details[open] .receipt-actions{margin-top:10px}
      [hidden]{display:none!important}@media(max-width:480px){.eli-reservas{padding:17px;margin:12px auto}.eli-logo{font-size:26px}}
      </style><section class="eli-reservas"><header class="eli-header"><h2 class="eli-logo">✧ Eli Beauty Studio ✧</h2><p class="eli-subtitulo">♡ Reserva tu momento de belleza ♡</p><p style="color:#a88b68;font-size:13px">🎁 Reserva online y recibe un 5% de descuento</p></header>
      <form><h3 class="eli-seccion-titulo">Información personal</h3><label for="name">Nombre completo</label><input id="name" name="name" required maxlength="160" autocomplete="name" placeholder="Escribe tu nombre completo"><label for="phone">Teléfono</label><input id="phone" name="phone" type="tel" autocomplete="tel" maxlength="20" required placeholder="Tu número de teléfono">
      <h3 class="eli-seccion-titulo">Elige tu servicio</h3><label for="category">Categoría</label><select id="category" name="category"></select><label for="service">Servicio</label><select id="service" name="service"></select>
      <h3 class="eli-seccion-titulo">Fecha y horario</h3><label for="date">Fecha de tu cita</label><input type="date" id="date" name="date" required><label for="hour">Hora solicitada (pendiente de confirmación)</label><select id="hour" name="hour"></select>
      <div class="eli-precios"><h3 style="font-family:Georgia,serif;color:#bd9953;margin:0 0 15px">✧ Resumen de tu reserva ✧</h3><p>💰 Precio original: <strong id="original"></strong></p><p class="eli-descuento">🎁 Descuento del 5%: <strong id="discount"></strong></p><h3 class="eli-total">Total a pagar: <span id="total"></span></h3></div>
      <div class="eli-horario"><strong>🕒 HORARIO DE ATENCIÓN</strong><br>Martes a Domingo<br>9:00 AM a 5:00 PM<br><span style="color:#b75e73">❌ Lunes cerrado</span></div>
      <label class="eli-club-choice"><input type="checkbox" name="wantsClubGroup"><span>Quiero unirme al Club de Fans ELI en WhatsApp<small>Con tu perfil puedes enviar tu solicitud de ingreso al grupo.</small></span></label>
      <div class="status" role="status" aria-live="polite"></div><button type="submit">Registrar y abrir WhatsApp</button></form>
      <div class="receipt" hidden role="group" aria-label="Carnet de reserva"></div><p class="eli-pie">Gracias por elegirnos · Eli Beauty Studio</p></section>`;
    target.append(host);
    const q=s=>shadow.querySelector(s), form=q("form"), fields=form.elements, receipt=q(".receipt"), status=q(".status"), submit=q("button");
    const direct=typeof options.openChat==="function"&&!!window.EliCita;
    let chatSubmit;
    if(direct){
      const info=document.createElement("p");
      info.className="eli-chat-info";
      info.textContent="Con WhatsEli guardas tu solicitud y hablas con ELI sin crear una cuenta. Un operador real puede leer y responder. El chat dura 24 horas en esta pestaña. El salón confirmará tu cita.";
      chatSubmit=document.createElement("button");
      chatSubmit.type="submit";chatSubmit.textContent="Registrar y hablar con ELI";
      chatSubmit.className="eli-whatseli";
      submit.after(info,chatSubmit);
    }
    async function enterChat(){
      status.textContent="Tu solicitud está guardada. Abriendo WhatsEli…";
      try{await options.openChat(saved)}
      catch{status.textContent="Tu solicitud sigue guardada. Vuelve a abrir el chat o usa WhatsApp. No necesitas reservar otra vez."}
    }
    let completed=false, pending=null, saved=null, checking=false, saving=false, availabilityRequest=0;
    const usesLiveAvailability=typeof options.getAvailability==="function";
    async function refreshAvailability(occupied=false){
      const request=++availabilityRequest, date=fields.date.value;
      fields.hour.replaceChildren(new Option("Selecciona una fecha",""));
      fields.hour.disabled=true;
      checking=false;
      if(!validDate(date))return;
      checking=true;
      status.textContent="Consultando horarios disponibles…";
      try{
        const slots=await options.getAvailability(date);
        if(request!==availabilityRequest||completed)return;
        if(!Array.isArray(slots)||slots.some(hour=>!hours.includes(hour)))throw Error();
        fields.hour.replaceChildren(
          new Option(slots.length?"Selecciona un horario":"Sin horarios disponibles",""),
          ...slots.map(hour=>new Option(hourLabel(hour),hour))
        );
        fields.hour.disabled=!slots.length;
        status.textContent=!slots.length?"No hay horarios disponibles para esta fecha.":occupied?"Ese horario ya está ocupado. Elige otro horario.":"";
      }catch{
        if(request===availabilityRequest&&!completed)status.textContent="No se pudieron consultar los horarios. Vuelve a seleccionar la fecha.";
      }finally{
        if(request===availabilityRequest)checking=false;
      }
    }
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
    if(usesLiveAvailability){
      fields.hour.replaceChildren(new Option("Selecciona una fecha",""));
      fields.hour.disabled=true;
    }else fields.hour.replaceChildren(...hours.map(h=>new Option(hourLabel(h),h)));
    fields.date.min=today();
    fields.name.value=options.name||"";fields.phone.value=options.phone||"";
    fields.category.addEventListener("change",services);
    fields.service.addEventListener("change",refresh);
    fields.date.addEventListener("change",()=>{
      if(fields.date.value&&!validDate(fields.date.value)){status.textContent="Elige una fecha válida. Los lunes estamos cerrados.";fields.date.value="";}
      else status.textContent="";
      if(usesLiveAvailability)void refreshAvailability();
    });
    services();
    const gallery=insertGallery(q(".eli-reservas"),form,(category,service)=>{
      fields.category.value=category;services();fields.service.value=service;refresh();
    },artwork,catalog,money,chatSubmit);
    const button=(text,action)=>{
      const b=document.createElement("button");b.type="button";b.textContent=text;b.addEventListener("click",action);return b;
    };
    const link=(text,href)=>{
      const a=document.createElement("a");a.className="action";a.textContent=text;a.href=href;return a;
    };
    const canExport=()=>typeof options.canExport==="function"&&options.canExport();
    const receiptActions=document.createElement("div");
    receiptActions.className="receipt-actions";
    let lastExportAccess;
    function updateReceiptActions(){
      if(!saved)return;
      const access=canExport();
      if(lastExportAccess===access)return;
      lastExportAccess=access;
      receiptActions.replaceChildren();
      if(!access){
        const notice=document.createElement("p");
        notice.textContent="Completa tu perfil para compartir o descargar el carnet.";
        receiptActions.append(notice);
        if(typeof options.onJoin==="function")receiptActions.append(button("Registrarme o completar mi perfil",()=>options.onJoin(saved)));
        if(typeof options.onSignIn==="function")receiptActions.append(button("Ya tengo perfil · Iniciar sesión",options.onSignIn));
        return;
      }
      const whatsApp=(label,text)=>{
        const anchor=link(label,salonWhatsApp(text));
        anchor.target="_blank";
        anchor.rel="noopener noreferrer";
        anchor.addEventListener("click",event=>{if(!canExport())event.preventDefault();});
        return anchor;
      };
      const group=whatsApp("Solicitar acceso al Club de Fans ELI en WhatsApp",
        "Hola, Eli Beauty Studio. Quiero unirme al grupo privado de WhatsApp del Club de Fans ELI. Mi código de reserva es "+saved.code+".");
      group.classList.add("eli-club-whatsapp");
      receiptActions.append(group);
      try{
        const png=drawReceipt(saved).toDataURL("image/png");
        const filename="carnet-eli-"+saved.code.replace(/[^A-Za-z0-9-]/g,"")+".png";
        const image=document.createElement("img");
        image.src=png;
        image.alt="Carnet de reserva de "+saved.name;
        const download=link("Descargar carnet",png);
        download.download=filename;
        download.addEventListener("click",event=>{if(!canExport())event.preventDefault();});
        receiptActions.prepend(image);
        receiptActions.append(download);
        if(typeof navigator.share==="function"&&typeof navigator.canShare==="function"){
          receiptActions.append(button("Compartir carnet",async()=>{
            if(!canExport())return;
            try{
              const blob=await (await fetch(png)).blob();
              if(!canExport())return;
              const file=new File([blob],filename,{type:"image/png"});
              if(navigator.canShare({files:[file]}))await navigator.share({files:[file]});
              else status.textContent="Puedes descargar la imagen del carnet.";
            }catch(error){
              if(error.name!=="AbortError"&&canExport())status.textContent="Puedes descargar el carnet y compartirlo desde tu teléfono.";
            }
          }));
        }
      }catch{
        const retry=button("Volver a generar carnet",()=>{
          lastExportAccess=undefined;
          updateReceiptActions();
        });
        receiptActions.append(retry);
      }
    }
    host.addEventListener("eli-booking-profile-change",updateReceiptActions);
    function renderReceipt(row) {
      const heading=document.createElement("h3");
      heading.textContent="Solicitud registrada";
      heading.tabIndex=-1;
      const details=document.createElement("p");
      details.textContent=row.service+" · "+dateLabel(row.date)+" · "+hourLabel(row.hour)+" · "+money(row.total);
      const note=document.createElement("p");
      note.textContent="El turno está pendiente de confirmación por el equipo.";
      const sendBooking=link("Abrir WhatsApp",salonWhatsApp(message(row,canExport())));
      sendBooking.target="_blank";
      sendBooking.rel="noopener noreferrer";
      const sendHelp=document.createElement("p");
      sendHelp.textContent="Pulsa Enviar en WhatsApp para avisar al salón.";
      const carnetOptions=document.createElement("details");
      const carnetLabel=document.createElement("summary");
      carnetLabel.textContent="Opciones del carnet";
      carnetOptions.append(carnetLabel,receiptActions);
      status.textContent="";
      receipt.replaceChildren(heading,details,note,sendBooking,sendHelp,carnetOptions,status,button("Pedir otra cita",()=>{
        const parent=host.parentNode;
        host.remove();
        mount(parent,options);
      }));
      if(direct)sendBooking.before(button("Continuar mi cita con ELI",enterChat));
      updateReceiptActions();
      receipt.hidden=false;
      gallery.bookingNav.hidden=true;
      submit.disabled=true;
      form.hidden=true;
      for(const field of fields){if(field!==submit)field.disabled=true;}
      heading.focus();
      return sendBooking.href;
    }
    form.addEventListener("submit",async e=>{
      e.preventDefault();if(completed||saving||submit.disabled)return;
      if(checking)return;
      if(usesLiveAvailability&&fields.hour.disabled){
        if(validDate(fields.date.value))await refreshAvailability();
        return;
      }
      const item=selectedItem(), category=selected(), name=fields.name.value.trim(), phone=fields.phone.value.trim(), date=fields.date.value,hour=fields.hour.value;
      if(!name||!/^[0-9+()\s-]{6,20}$/.test(phone)||phone.replace(/\D/g,"").length<6||!validDate(date)||!hours.includes(hour)||!item){status.textContent="Revisa tus datos, servicio, fecha y horario.";return;}
      if(typeof options.registerReservation!=="function"){status.textContent="La conexión independiente de reservas aún no está configurada. No se ha registrado ninguna cita.";return;}
      const draft={name,phone,date,hour,categoryId:category[0],category:category[1],service:item[0],...amounts(item[1])};
      const fingerprint=JSON.stringify(draft);
      if(pending&&pending.fingerprint!==fingerprint){status.textContent="Existe un intento pendiente. Comprueba con el salón antes de cambiar los datos.";return;}
      pending ||= {fingerprint,id:crypto.randomUUID()};
      saving=true;fields.date.disabled=true;fields.hour.disabled=true;
      submit.disabled=true;status.textContent="Registrando solicitud…";
      // Open the tab on the submit gesture so the asynchronous registration can
      // hand off to WhatsApp without losing the confirmation in EDDELI.
      let whatsappTab;
      const toEli=direct&&e.submitter===chatSubmit;
      if(direct)chatSubmit.disabled=true;
      if(!toEli)try{
        whatsappTab=window.open("about:blank","_blank");
        if(whatsappTab)whatsappTab.opener=null;
      }catch{}
      try{
        const result=await options.registerReservation({...draft,requestId:pending.id});
        if(!result||typeof result.code!=="string"||!result.code.trim()||result.registered!==true)throw Error("No se pudo confirmar el registro de la solicitud.");
        if(result.price!==draft.price||result.discount!==draft.discount||result.total!==draft.total)throw Error("El servidor devolvió un precio diferente. Comprueba la reserva antes de volver a enviar.");
        saved={...draft,code:result.code,requestId:pending.id,wantsClubGroup:fields.wantsClubGroup.checked};completed=true;
        if(typeof options.onRegistered==="function")options.onRegistered(saved);
        const whatsappUrl=renderReceipt(saved);
        if(toEli)await enterChat();
        if(whatsappTab&&!whatsappTab.closed){
          try{
            whatsappTab.location.replace(whatsappUrl);
            whatsappTab=null;
          }catch{}
        }
      }catch(error){
        if(!completed&&error.message==="Ese horario ya está ocupado."){
          pending=null;
          if(whatsappTab&&!whatsappTab.closed)whatsappTab.close();
          await refreshAvailability(true);
        }else status.textContent=error.message||"No se pudo registrar la cita. Reintenta con los mismos datos.";
      }
      finally{
        if(whatsappTab&&!whatsappTab.closed)whatsappTab.close();
        saving=false;
        if(!completed){
          fields.date.disabled=false;
          fields.hour.disabled=usesLiveAvailability&&!Array.from(fields.hour.options).some(option=>option.value);
        }
        submit.disabled=completed;
        if(direct)chatSubmit.disabled=completed;
      }
    });
    return host;
  }
  return {mount,coverImage:artwork.hero,amounts,validDate,hours:[...hours],categoryCount:catalog.length,serviceCount:catalog.reduce((n,c)=>n+c[2].length,0)};
})();
