(() => {
  const byId = id => document.getElementById(id);
  const open = byId("abrir-reservas-estudio");
  const form = byId("estudio-form");
  const status = byId("estudio-estado");
  const category = byId("estudio-categoria");
  const service = byId("estudio-servicio");
  const date = byId("estudio-fecha");
  const time = byId("estudio-hora");
  const summary = byId("estudio-resumen");
  const account = byId("estudio-cuenta");
  const submit = byId("estudio-confirmar");
  const receipt = byId("estudio-carnet");
  const money = value => new Intl.NumberFormat("es-ES", {
    minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always"
  }).format(value) + " CUP";
  const breakdown = (price, discount) => money(price) + " − 5 % (" + money(discount) + ")";
  const today = () => new Intl.DateTimeFormat("sv-SE", {timeZone: "America/Havana"}).format(new Date());
  const chatEntry = byId("estudio-acceso-chat");
  const chatLink = byId("estudio-whatseli");
  // Navigate to the existing public flow without submitting the authenticated form.
  function showPublicForm() {
    const host = Array.from(document.querySelectorAll("#club-eli .eli-club-booking"))
      .find(el => !el.closest("[hidden]") && el.shadowRoot);
    const root = host?.shadowRoot;
    const start = root?.querySelector(".eli-home button.eli-whatseli");
    if (!start) return false;
    const booking = root.querySelector("form");
    if (booking.hidden && root.querySelector(".receipt")?.hidden) start.click();
    return true;
  }
  chatLink?.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    if (!window.openClubHome || !window.ELIClubNavigate || !window.EliCita) return;
    window.openClubHome();
    window.ELIClubNavigate("appointment");
    if (showPublicForm()) event.preventDefault();
  });
  window.addEventListener("DOMContentLoaded", () => {
    if (location.hash === "#citas-club-eli" && new URLSearchParams(location.search).get("reserva") === "whatseli") showPublicForm();
  }, {once:true});
  let catalog = [];
  let attempt;
  let owner;
  let completed = false;
  let receiptUrl;

  function option(text, value) {
    return new Option(text, value);
  }

  function selectedService() {
    return catalog.find(row => row.id === service.value);
  }

  function updateSummary() {
    const row = selectedService();
    if (!row) {
      summary.textContent = "";
      return;
    }
    const price = Number(row.precio);
    summary.textContent = breakdown(price, price * .05) + " = " + money(price * .95);
  }

  function updateServices() {
    service.replaceChildren(...catalog.filter(row => row.categoria === category.value)
      .map(row => option(row.servicio, row.id)));
    updateSummary();
  }

  async function load() {
    date.min = today();
    const {data: {session}, error: authError} = await supabaseClient.auth.getSession();
    if (authError) throw authError;
    const nextOwner = session?.user.id;
    if (nextOwner !== owner) {
      reset();
      owner = nextOwner;
    }
    account.hidden = Boolean(session);
    form.hidden = !session || completed;
    if (!session || catalog.length) return;
    const {data, error} = await supabaseClient.from("estudio_servicios")
      .select("id,categoria,servicio,precio").order("orden");
    if (error) throw error;
    catalog = data;
    category.replaceChildren(...Array.from(new Set(catalog.map(row => row.categoria)),
      name => option(name, name)));
    updateServices();
    submit.disabled = !catalog.length;
  }

  function reset() {
    attempt = undefined;
    completed = false;
    if(chatEntry)chatEntry.hidden = false;
    if (receiptUrl) URL.revokeObjectURL(receiptUrl);
    receiptUrl = undefined;
    byId("estudio-imagen").removeAttribute("src");
    byId("estudio-descarga").removeAttribute("href");
    byId("estudio-whatsapp").removeAttribute("href");
    receipt.hidden = true;
    status.textContent = "";
    form.reset();
    if (catalog.length) updateServices();
    submit.disabled = !catalog.length;
  }

  async function drawCard(row) {
    const canvas = document.createElement("canvas");
    canvas.width = 840;
    canvas.height = 1040;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("El navegador no puede generar el carnet.");
    const [year, month, day] = row.fecha.split("-");
    const bookingDate = day + "/" + month + "/" + year;
    const bookingTime = row.hora.slice(0, 5);
    const rows = [
      ["CÓDIGO DE RESERVA", row.id],
      ["CLIENTE", row.nombre],
      ["TELÉFONO", row.telefono],
      ["FECHA Y HORA", bookingDate + " · " + bookingTime],
      ["CATEGORÍA", row.categoria],
      ["SERVICIO", row.servicio]
    ];
    const title = "ELI BEAUTY STUDIO";
    const subtitle = "CARNET DE RESERVA";
    const priceBreakdown = breakdown(row.precio, row.descuento);
    const total = "= " + money(row.total);
    const totalLabel = "TOTAL A COBRAR";
    ctx.fillStyle = "#fff8f4";
    ctx.fillRect(0, 0, 840, 1040);
    ctx.strokeStyle = "#bd9953";
    ctx.lineWidth = 4;
    ctx.strokeRect(15, 15, 810, 1010);
    ctx.fillStyle = "#742641";
    ctx.fillRect(18, 18, 804, 166);
    ctx.fillStyle = "#fff8f4";
    ctx.textAlign = "center";
    ctx.font = "bold 46px Georgia";
    ctx.fillText(title, 420, 96, 740);
    ctx.font = "bold 25px Arial";
    ctx.fillText(subtitle, 420, 142);
    ctx.textAlign = "left";
    rows.forEach(([label, value], index) => {
      const y = 232 + index * 94;
      ctx.fillStyle = "#742641";
      ctx.font = "bold 18px Arial";
      ctx.fillText(label, 62, y);
      ctx.fillStyle = "#352028";
      ctx.font = (index >= 4 ? "bold 35px" : "30px") + " Arial";
      ctx.fillText(value, 62, y + 39, 716);
      ctx.fillStyle = "#e5d2a8";
      ctx.fillRect(62, y + 55, 716, 2);
    });
    ctx.fillStyle = "#f9dce1";
    ctx.fillRect(43, 796, 754, 194);
    ctx.fillStyle = "#742641";
    ctx.textAlign = "center";
    ctx.font = "bold 32px Arial";
    ctx.fillText(priceBreakdown, 420, 852, 706);
    ctx.font = "bold 60px Georgia";
    ctx.fillText(total, 420, 927, 706);
    ctx.font = "bold 23px Arial";
    ctx.fillText(totalLabel, 420, 966);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("No se pudo crear la imagen.");
    if (receiptUrl) URL.revokeObjectURL(receiptUrl);
    receiptUrl = URL.createObjectURL(blob);
    byId("estudio-imagen").src = receiptUrl;
    const download = byId("estudio-descarga");
    download.href = receiptUrl;
    download.download = "carnet-eli-" + row.id + ".png";
    const message = [
      "✨ *" + title + "*",
      "🎫 *" + subtitle + "*",
      "",
      "🔖 *Código de reserva:* " + row.id,
      "👤 *Cliente:* " + row.nombre,
      "📱 *Teléfono:* " + row.telefono,
      "📅 *Fecha:* " + bookingDate,
      "🕐 *Hora:* " + bookingTime,
      "🏷️ *Categoría:* " + row.categoria,
      "👁️ *Servicio:* " + row.servicio,
      "",
      "💰 *Precio original:* " + money(row.precio),
      "💸 *Descuento (5 %):* " + money(row.descuento),
      "💳 *Total a cobrar:* " + money(row.total)
    ].join("\n");
    byId("estudio-whatsapp").href = "https://wa.me/393509537237?text=" + encodeURIComponent(message);
    receipt.hidden = false;
  }

  open.addEventListener("click", () => {
    window.go("reservas-estudio");
    byId("reservas-estudio-titulo").focus();
    load().catch(() => { status.textContent = "No se pudo cargar el catálogo. Inténtalo de nuevo."; });
  });

  byId("volver-inicio-desde-reservas").addEventListener("click", () => {
    window.go("inicio");
    open.focus();
  });
  byId("estudio-acceder").addEventListener("click", () => window.go("acceso"));
  byId("estudio-nueva").addEventListener("click", () => {
    reset();
    form.hidden = false;
    byId("estudio-nombre").focus();
  });
  category.addEventListener("change", updateServices);
  service.addEventListener("change", updateSummary);
  for (let hour = 9; hour <= 17; hour++) {
    const value = String(hour).padStart(2, "0") + ":00";
    time.add(option(value, value));
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const values = {
      servicio_id: service.value,
      nombre: byId("estudio-nombre").value.trim(),
      telefono: byId("estudio-telefono").value.trim(),
      fecha: date.value,
      hora: time.value
    };
    if (!selectedService() || values.fecha < today() ||
        new Date(values.fecha + "T12:00:00Z").getUTCDay() === 1) {
      status.textContent = "Elige un servicio y una fecha disponible. Los lunes el estudio está cerrado.";
      return;
    }
    const key = JSON.stringify(values);
    if (attempt?.key !== key) attempt = {key, id: crypto.randomUUID()};
    submit.disabled = true;
    if(chatEntry)chatEntry.hidden = true;
    status.textContent = "Comprobando disponibilidad…";
    let saved;
    try {
      const result = await supabaseClient.from("estudio_reservas")
        .insert({id: attempt.id, ...values}).select().single();
      if (result.error) {
        const prior = await supabaseClient.from("estudio_reservas")
          .select().eq("id", attempt.id).maybeSingle();
        if (!prior.data) throw result.error;
        saved = prior.data;
      } else {
        saved = result.data;
      }
    } catch (error) {
      status.textContent = error.code === "23505" ? "Ese horario ya está reservado. Elige otro horario." :
        error.code === "22023" ? "Elige un horario futuro y un servicio disponible." :
        "No se pudo comprobar la reserva. Puedes intentar de nuevo con los mismos datos.";
      submit.disabled = false;
      if(chatEntry && ["23505","22023"].includes(error.code))chatEntry.hidden = false;
      return;
    }
    completed = true;
    form.hidden = true;
    status.textContent = "Reserva guardada.";
    try {
      await drawCard(saved);
      byId("estudio-whatsapp").focus();
    } catch {
      status.textContent = "La reserva se guardó. Código: " + saved.id + ". El carnet no se pudo generar.";
    }
  });
})();
