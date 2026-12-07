"use strict";

window.createEliMarketing = function ({element: $, getClient, getUser}) {
  const panel = $("eliMarketing");
  const groups = {studio: "ELI BEAUTY STUDIO", club: "Club de Fans ELI"};
  const events = {
    created: "Creada", edited: "Editada", approved: "Aprobada", prepared: "Preparada para compartir",
    handoff: "Compartida desde el dispositivo", sent_manual: "Envío declarado por la administradora"
  };
  const pageSize = 25;
  const site = "https://eddeli1985.github.io/eddeli/";
  const havana = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Havana", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });
  const localTime = value => havana.format(new Date(value));
  let actor, owner, campaign, image, messageFile, pendingId;
  let generation = 0;
  let offset = 0;
  let busy = false;
  let dirty = false;
  let prepared = false;
  let downloadUrl;
  let copiedText;

  function status(text) {
    $("emStatus").textContent = text;
  }

  function showImage(value) {
    image = value || null;
    $("emPreview").hidden = !image;
    if (image) $("emPreview").src = image;
    else $("emPreview").removeAttribute("src");
    renderActions();
  }

  function renderActions() {
    const locked = Boolean(campaign?.released_at);
    $("emFields").disabled = busy || locked;
    $("emRemoveImage").disabled = !image;
    $("emApprove").disabled = busy || dirty || !campaign || Boolean(campaign.approved_at);
    $("emPrepare").disabled = busy || dirty || !campaign?.approved_at ||
      (!locked && Boolean(campaign.scheduled_at && Date.parse(campaign.scheduled_at) > Date.now()));
    $("emSharing").hidden = !prepared;
    $("emNew").disabled = busy;
    $("emRefresh").disabled = busy;
    $("emAvailability").disabled = busy;
    $("emShare").hidden = !navigator.share;
    $("emShare").disabled = busy || !prepared;
    $("emConfirmSent").disabled = busy || !prepared;
  }

  function clearShare() {
    prepared = false;
    messageFile = null;
    copiedText = null;
    $("emCopyFallback").value = "";
    $("emCopyFallback").hidden = true;
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = null;
    $("emDownload").removeAttribute("href");
    $("emDownload").hidden = true;
  }

  function clearEditor() {
    campaign = null;
    pendingId = null;
    dirty = false;
    clearShare();
    $("emForm").reset();
    $("emEvents").replaceChildren();
    showImage(null);
  }

  function reset() {
    generation++;
    actor = owner = null;
    busy = false;
    offset = 0;
    clearEditor();
    $("emHistory").replaceChildren();
    $("emDate").value = "";
    $("emSlots").textContent = "";
    $("emContent").hidden = true;
    panel.open = false;
    status("");
  }

  async function rpc(action, input = {}, context = generation) {
    const {data, error} = await getClient().rpc("eli_marketing", {p_action: action, p_input: input});
    if (context !== generation || (owner && owner !== getUser()?.id)) throw new Error();
    if (error?.code === "42501") {
      reset();
      throw new Error("Acceso de marketing no autorizado.");
    }
    if (error) throw new Error(error.code === "40001" || error.code === "22023" ? error.message :
      "No se pudo completar la operación. Comprueba tu conexión e inténtalo de nuevo.");
    return data;
  }

  async function run(work) {
    if (busy) return;
    const context = generation;
    busy = true;
    renderActions();
    status("");
    try {
      await work(context);
    } catch (error) {
      if (context === generation) status(error.message || "No se pudo completar la operación.");
    } finally {
      if (context === generation) {
        busy = false;
        renderActions();
      }
    }
  }

  function loadCampaign(data) {
    clearShare();
    campaign = data;
    pendingId = null;
    dirty = false;
    $("emGroup").value = data.audience;
    $("emText").value = data.body;
    $("emImage").value = "";
    $("emSchedule").value = data.scheduled_at ? localTime(data.scheduled_at).replace(" ", "T") : "";
    $("emEvents").replaceChildren(...(data.events || []).map(event => {
      const row = document.createElement("li");
      row.textContent = events[event.action] + " · " + event.actor + " · " + localTime(event.occurred_at) + " (Cuba)";
      return row;
    }));
    showImage(data.image);
  }

  async function refreshHistory() {
    const rows = await rpc("list", {offset});
    $("emPrevious").disabled = offset === 0;
    $("emNext").disabled = rows.length < pageSize;
    $("emHistory").replaceChildren(...rows.map(data => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      const state = data.released_at ? "Preparada" : data.approved_at ? "Aprobada" : "Borrador";
      const schedule = data.scheduled_at ? " · " + localTime(data.scheduled_at) + " (Cuba)" : "";
      button.type = "button";
      button.textContent = groups[data.audience] + " · " + state + schedule + " · " + data.excerpt;
      button.onclick = () => {
        if (dirty && !window.confirm("¿Abrir esta campaña y descartar los cambios sin guardar?")) return;
        return run(async () => loadCampaign(await rpc("load", {id: data.id})));
      };
      item.append(button);
      return item;
    }));
  }

  function markDirty() {
    dirty = true;
    renderActions();
  }

  function drawImage(photo) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 900;
    const ctx = canvas.getContext("2d");
    if (photo) {
      const scale = Math.min(900 / photo.width, 900 / photo.height);
      const width = Math.round(photo.width * scale);
      const height = Math.round(photo.height * scale);
      canvas.width = width;
      canvas.height = height;
      ctx.fillStyle = "#fff8f4";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(photo, 0, 0, width, height);
      return canvas.toDataURL("image/jpeg", .82);
    }
    const club = $("emGroup").value === "club";
    ctx.fillStyle = club ? "#742641" : "#075e54";
    ctx.fillRect(0, 0, 900, 900);
    ctx.strokeStyle = "#edcf8b";
    ctx.lineWidth = 3;
    ctx.strokeRect(35, 35, 830, 830);
    ctx.fillStyle = "#edcf8b";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText(groups[$("emGroup").value], 76, 125, 745);
    ctx.font = "bold 56px Georgia";
    ctx.fillStyle = "#fff8f4";
    ctx.fillText($("emTopic").selectedOptions[0].textContent, 76, 225, 745);
    ctx.font = "32px sans-serif";
    const text = $("emText").value.trim();
    if (!text) throw new Error("Escribe o genera el texto de la campaña primero.");
    const short = text.replaceAll(site, "").trim();
    const lines = [];
    let line = "";
    for (const word of short.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > 745) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
    if (lines.length > 10) throw new Error("Acorta el texto para que quepa en la pieza gráfica.");
    lines.forEach((value, index) => ctx.fillText(value, 76, 315 + index * 43, 745));
    ctx.fillStyle = "#edcf8b";
    ctx.font = "26px sans-serif";
    ctx.fillText(site, 76, 810, 745);
    return canvas.toDataURL("image/png");
  }

  function setImage(value) {
    if (value?.length > 800000) throw new Error("La imagen procesada supera el tamaño permitido.");
    showImage(value);
    markDirty();
  }

  function selection() {
    return {audience: $("emGroup").value, topic: $("emTopic").value, kind: $("emKind").value};
  }

  function sharePayload() {
    const data = {text: campaign.body};
    if (messageFile) data.files = [messageFile];
    return data;
  }

  function identifier() {
    return {id: campaign.id, revision: campaign.revision};
  }

  async function change(action) {
    const id = identifier();
    await rpc(action, id);
    loadCampaign(await rpc("load", {id: id.id}));
    await refreshHistory();
  }

  panel.addEventListener("toggle", () => {
    if (!panel.open || !getUser()) return;
    void run(async context => {
      const uid = getUser().id;
      const verified = await rpc("access", {}, context);
      if (uid !== getUser()?.id) return;
      actor = verified;
      owner = uid;
      $("emContent").hidden = false;
      $("emDate").value ||= localTime(Date.now()).slice(0, 10);
      await refreshHistory();
    });
  });
  $("emNew").onclick = () => {
    if (!dirty || window.confirm("¿Crear otra campaña y descartar los cambios sin guardar?")) {
      clearEditor();
      status("");
    }
  };
  $("emRefresh").onclick = () => run(refreshHistory);
  for (const [id, direction] of [["emPrevious", -1], ["emNext", 1]]) {
    $(id).onclick = () => run(async () => {
      offset += pageSize * direction;
      try { await refreshHistory(); } catch (error) {
        offset -= pageSize * direction;
        throw error;
      }
    });
  }
  $("emForm").oninput = event => {
    if (["audience", "body", "schedule"].includes(event.target.name)) markDirty();
  };
  $("emImage").onchange = () => run(async context => {
    const file = $("emImage").files[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 10000000) {
      $("emImage").value = "";
      throw new Error("Usa una imagen PNG, JPEG o WebP de hasta 10 MB.");
    }
    const bitmap = await createImageBitmap(file);
    try {
      if (context === generation) setImage(drawImage(bitmap));
    } finally {
      bitmap.close();
      if (context === generation) $("emImage").value = "";
    }
  });
  $("emRemoveImage").onclick = () => setImage(null);
  $("emGenerateImage").onclick = () => run(async () => setImage(drawImage()));
  $("emTemplate").onclick = () => {
    const {audience, kind} = selection();
    const topic = $("emTopic").selectedOptions[0].textContent.toLowerCase();
    const studio = "✨ ELI BEAUTY STUDIO\nTe esperamos para tu próxima cita de " + topic + ".\n" +
      (kind === "offer" ? "Escríbenos para conocer nuestras ofertas vigentes y consultar sus condiciones." :
        "Consulta los servicios y solicita tu cita.");
    const club = "💖 Club de Fans ELI\n" +
      (kind === "offer" ? "Socia, consulta en tu tarjeta las ofertas y los beneficios que tienes disponibles." :
        "Socia, revisa tus sellos y beneficios, y planea tu próxima visita.");
    $("emText").value = (audience === "studio" ? studio : club) + "\n" + site;
    markDirty();
  };
  $("emAskEli").onclick = () => run(async context => {
    const {data, error} = await getClient().functions.invoke("whatseli-chat", {
      body: {mode: "marketing_draft", ...selection()}
    });
    if (context !== generation) return;
    if (error || !data?.reply) {
      const details = await error?.context?.json?.().catch(() => null);
      throw new Error(details?.error || "No se pudo obtener un borrador de ELI. Puedes usar una plantilla.");
    }
    $("emText").value = data.reply + "\n" + site;
    markDirty();
    status("Borrador de ELI listo para revisar.");
  });
  $("emForm").onsubmit = event => {
    event.preventDefault();
    void run(async () => {
      const body = $("emText").value.trim();
      if (!body) throw new Error("Escribe el texto de la campaña.");
      pendingId ||= crypto.randomUUID();
      const saved = await rpc("save", {
        id: campaign?.id || pendingId, revision: campaign?.revision, audience: selection().audience,
        body, image, schedule: $("emSchedule").value || null
      });
      loadCampaign(saved);
      await refreshHistory();
      status("Campaña guardada.");
    });
  };
  $("emApprove").onclick = () => run(async () => {
    if (dirty || !campaign) return;
    await change("approve");
    status("Campaña aprobada por " + actor + ".");
  });
  $("emPrepare").onclick = () => run(async () => {
    if (dirty || !campaign) return;
    await change("prepare");
    if (campaign.image) {
      const [metadata, raw] = campaign.image.split(",");
      const mime = metadata.split(/[:;]/)[1];
      const bytes = Uint8Array.from(atob(raw), char => char.charCodeAt(0));
      messageFile = new File([bytes], "eli-marketing." + mime.split("/")[1], {type: mime});
      downloadUrl = URL.createObjectURL(messageFile);
      $("emDownload").href = downloadUrl;
      $("emDownload").download = messageFile.name;
      $("emDownload").hidden = false;
    }
    copiedText = campaign.body;
    prepared = true;
    $("emShareGroup").textContent = "En WhatsApp Business, elige el grupo «" + groups[campaign.audience] + "».";
  });
  $("emShare").onclick = () => run(async context => {
    if (!prepared) return;
    const data = sharePayload();
    if (messageFile && !navigator.canShare?.(data)) {
      throw new Error("Copia el texto y descarga la imagen para adjuntarla en WhatsApp Business.");
    }
    try { await navigator.share(data); } catch (error) {
      if (error.name === "AbortError") return;
      throw new Error("No se pudo abrir la opción de compartir. Puedes copiar el texto y descargar la imagen.");
    }
    if (context !== generation) return;
    await rpc("handoff", identifier());
    status("El dispositivo abrió la compartición. Registra el envío después de confirmarlo en WhatsApp.");
  });
  $("emCopy").onclick = async () => {
    if (!copiedText) return;
    try {
      await navigator.clipboard.writeText(copiedText);
      status("Texto copiado.");
    } catch {
      const fallback = $("emCopyFallback");
      fallback.value = copiedText;
      fallback.hidden = false;
      fallback.select();
      status("Selecciona y copia el texto de la campaña.");
    }
  };
  $("emConfirmSent").onclick = () => {
    if (!prepared || !window.confirm("¿Confirmas que enviaste esta campaña al grupo «" + groups[campaign.audience] + "»?")) return;
    void run(async () => {
      await change("sent_manual");
      status("Envío registrado por " + actor + ".");
    });
  };
  $("emDate").onchange = () => { $("emSlots").textContent = ""; };
  $("emAvailability").onclick = () => run(async () => {
    const date = $("emDate").value;
    if (!date) throw new Error("Elige el día que quieres consultar.");
    $("emSlots").textContent = "Consultando agenda…";
    try {
      const lastSlots = await rpc("availability", {date});
      if (date !== $("emDate").value) return;
      $("emSlots").textContent = (lastSlots.slots.length ? "Horarios libres: " + lastSlots.slots.join(", ") :
        "La agenda registrada no muestra horarios libres.") + " · Consultado " + localTime(lastSlots.checked_at) + " (Cuba).";
    } catch (error) {
      $("emSlots").textContent = "";
      throw error;
    }
  });
  setInterval(() => { if (panel.open && actor) renderActions(); }, 15000);
  return {reset};
};
