(() => {
  const get = id => document.getElementById(id);
  const links = [...document.querySelectorAll(".tool-nav a")];

  if (new URLSearchParams(location.search).get("desde") === "club") {
    const back = document.querySelector(".return-link");
    back.href = "./#club-eli";
    back.textContent = "← Volver al Club";
  }

  function showTool() {
    const active = location.hash === "#juego" ? "juego" : "calendario";
    for (const link of links) {
      const target = link.hash.slice(1);
      const selected = target === active;
      get(target).hidden = !selected;
      if (selected) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  }

  window.addEventListener("hashchange", showTool);
  showTool();

  const noteKey = "eddeli.calendar.notes.v1";
  const monthFormat = new Intl.DateTimeFormat("es", { month: "long", year: "numeric" });
  const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "full" });
  const days = get("calendar-days");
  const note = get("note-text");
  const noteStatus = get("note-status");
  const noteRemove = get("note-remove");

  const dateKey = date => [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

  let selectedDate = new Date();
  let visibleMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
  let notes = readNotes();

  function readNotes() {
    try {
      const saved = JSON.parse(localStorage.getItem(noteKey) ?? "{}");
      return new Map(Object.entries(saved).filter(([key, text]) => /^\d{4}-\d{2}-\d{2}$/.test(key) && typeof text === "string" && text.trim()));
    } catch {
      return new Map();
    }
  }

  function renderMonth(focusSelected = false) {
    get("month-title").textContent = monthFormat.format(visibleMonth);
    days.replaceChildren();
    const year = visibleMonth.getFullYear();
    const month = visibleMonth.getMonth();
    const offset = (visibleMonth.getDay() + 6) % 7;
    const length = new Date(year, month + 1, 0).getDate();
    let selectedButton;

    for (let i = 0; i < offset; i++) {
      const spacer = document.createElement("span");
      spacer.setAttribute("aria-hidden", "true");
      days.append(spacer);
    }
    for (let day = 1; day <= length; day++) {
      const date = new Date(year, month, day, 12);
      const key = dateKey(date);
      const selected = key === dateKey(selectedDate);
      const hasNote = notes.has(key);
      const button = document.createElement("button");
      button.type = "button";
      button.className = hasNote ? "day has-note" : "day";
      button.textContent = day;
      button.setAttribute("aria-label", dateFormat.format(date) + (hasNote ? ", con nota" : ""));
      button.setAttribute("aria-pressed", String(selected));
      if (key === dateKey(new Date())) button.setAttribute("aria-current", "date");
      button.addEventListener("click", () => selectDate(date, true));
      days.append(button);
      if (selected) selectedButton = button;
    }
    if (focusSelected) selectedButton?.focus();
  }

  function showNote() {
    const key = dateKey(selectedDate);
    get("selected-date").textContent = dateFormat.format(selectedDate);
    note.value = notes.get(key) ?? "";
    noteRemove.hidden = !notes.has(key);
    noteStatus.textContent = "";
  }

  function selectDate(date, focusSelected = false) {
    selectedDate = date;
    visibleMonth = new Date(date.getFullYear(), date.getMonth(), 1);
    renderMonth(focusSelected);
    showNote();
  }

  function moveMonth(step) {
    const month = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + step, 1);
    const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    selectDate(new Date(month.getFullYear(), month.getMonth(), Math.min(selectedDate.getDate(), lastDay)));
  }

  function saveNote(text) {
    const updated = readNotes();
    const key = dateKey(selectedDate);
    if (text) updated.set(key, text);
    else updated.delete(key);
    try {
      localStorage.setItem(noteKey, JSON.stringify(Object.fromEntries(updated)));
      notes = updated;
      renderMonth();
      showNote();
      noteStatus.textContent = text ? "Nota guardada en este dispositivo." : "Nota eliminada.";
    } catch {
      noteStatus.textContent = "El navegador no pudo guardar los cambios.";
    }
  }

  get("month-prev").addEventListener("click", () => moveMonth(-1));
  get("month-next").addEventListener("click", () => moveMonth(1));
  get("calendar-today").addEventListener("click", () => selectDate(new Date()));
  get("calendar-note").addEventListener("submit", event => {
    event.preventDefault();
    const text = note.value.trim();
    if (text) saveNote(text);
    else {
      noteStatus.textContent = "Escribe una nota para guardarla.";
      note.focus();
    }
  });
  noteRemove.addEventListener("click", () => {
    saveNote("");
    note.focus();
  });
  window.addEventListener("storage", event => {
    if (event.key !== noteKey && event.key !== null) return;
    if (note.value !== (notes.get(dateKey(selectedDate)) ?? "")) return;
    notes = readNotes();
    renderMonth();
    showNote();
  });
  renderMonth();
  showNote();

  const icons = [
    { symbol: "💄", name: "Labial" },
    { symbol: "💅", name: "Esmalte" },
    { symbol: "🪞", name: "Espejo" },
    { symbol: "🪮", name: "Peine" },
    { symbol: "🧴", name: "Crema" },
    { symbol: "🌸", name: "Flor" },
  ];
  const board = get("game-board");
  const gameStatus = get("game-status");
  let first = null;
  let hideTimer;
  let attempts;
  let pairs;

  function updateScore() {
    get("game-score").textContent = `${pairs} de ${icons.length} parejas · ${attempts} ${attempts === 1 ? "intento" : "intentos"}`;
  }

  function paintCard(card, state) {
    const hidden = state === "hidden";
    card.button.textContent = hidden ? "✦" : card.icon.symbol;
    card.button.classList.toggle("revealed", !hidden);
    card.button.classList.toggle("matched", state === "matched");
    card.button.setAttribute("aria-disabled", String(!hidden));
    card.button.setAttribute("aria-label", hidden ? `Carta ${card.number}, boca abajo`
      : `Carta ${card.number}, ${card.icon.name}${state === "matched" ? ", pareja encontrada" : ""}`);
  }

  function flip(card) {
    if (hideTimer || card.matched || first === card) return;
    paintCard(card, "revealed");
    if (!first) {
      first = card;
      gameStatus.textContent = card.icon.name + ". Elige otra carta.";
      return;
    }

    const previous = first;
    first = null;
    attempts++;
    if (previous.icon === card.icon) {
      previous.matched = card.matched = true;
      paintCard(previous, "matched");
      paintCard(card, "matched");
      pairs++;
      gameStatus.textContent = pairs === icons.length ? `¡Encontraste todas las parejas en ${attempts} intentos!`
        : `¡Pareja encontrada! ${card.icon.name}.`;
    } else {
      gameStatus.textContent = `${previous.icon.name} y ${card.icon.name}. Prueba otra vez.`;
      hideTimer = setTimeout(() => {
        paintCard(previous, "hidden");
        paintCard(card, "hidden");
        hideTimer = undefined;
      }, 750);
    }
    updateScore();
  }

  function newGame() {
    clearTimeout(hideTimer);
    hideTimer = undefined;
    first = null;
    attempts = pairs = 0;
    const deck = [...icons, ...icons];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    board.replaceChildren();
    deck.forEach((icon, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "game-card";
      const card = { icon, button, number: index + 1, matched: false };
      paintCard(card, "hidden");
      button.addEventListener("click", () => flip(card));
      board.append(button);
    });
    gameStatus.textContent = "";
    updateScore();
  }

  get("game-reset").addEventListener("click", newGame);
  newGame();

  const offlineStatus = get("offline-status");
  const offlineFiles = ["./herramientas.html", "./herramientas.css", "./herramientas.js"];
  async function checkOfflineAvailability(unavailableMessage = "Todavía se están preparando para abrirse sin conexión.") {
    try {
      const cached = await Promise.all(offlineFiles.map(file => caches.match(file)));
      const ready = cached.every(Boolean);
      offlineStatus.textContent = ready ? "Calendario y juego disponibles sin conexión."
        : unavailableMessage;
    } catch {
      offlineStatus.textContent = "Abre esta página con internet para preparar el acceso sin conexión.";
    }
  }

  if ("serviceWorker" in navigator && "caches" in window) {
    checkOfflineAvailability();
    navigator.serviceWorker.addEventListener("controllerchange", () => checkOfflineAvailability());
    window.addEventListener("online", () => checkOfflineAvailability());
    window.addEventListener("offline", () => checkOfflineAvailability());
    navigator.serviceWorker.register("./sw.js").then(() => navigator.serviceWorker.ready)
      .then(() => checkOfflineAvailability())
      .catch(() => checkOfflineAvailability("Abre esta página con internet para preparar el acceso sin conexión."));
  } else {
    offlineStatus.textContent = "Este navegador requiere conexión para volver a abrir la página.";
  }
})();
