const CACHE_NAME = "eddeli-shell-v52";
const APP_SHELL = ["./", "./index.html", "./manifest.webmanifest", "./herramientas.html", "./herramientas.css", "./herramientas.js", "./icon.svg", "./icon-512.png", "./language.js?v=20261113-language-syntax-fix-1", "./lash-visual-library.js?v=20261113-part1-visual-1", "./lash-course-content.js?v=20261113-part1-content-1", "./lash-course-enhancements.js?v=20261113-part1-diagrams-1", "./lash-academic-library.js?v=20261114-illustrations-1", "./lash-material-catalog.js?v=20261114-styles-2"];
// Refresh the installed entry points together, leaving offline lessons intact.
const BOOKING_ASSETS = ["./whatseli/eli-retrato.webp", "./reservas-estudio.js?v=movil1", "./whatseli/abrir-cita.js?v=dialogo2",
  "./club-reservas-plantilla.js?v=dialogo2", "./club-de-fans-eli.js?v=whatseli-club1"];
const TOOLS_DOCUMENT = new URL("./herramientas.html", self.registration.scope).pathname;
const HOME_DOCUMENT = new URL("./", self.registration.scope).pathname;
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll([...APP_SHELL,...BOOKING_ASSETS].map(path => new Request(new URL(path, self.registration.scope), {cache:'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith("eddeli-shell-") && key !== CACHE_NAME).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  const network = fetch(event.request, {cache: "no-store"});
  event.waitUntil(network.then(response => {
    if (!response.ok) return;
    const copy = response.clone();
    return caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
  }).catch(() => {}));
  if (event.request.mode === "navigate" && !url.search && (url.pathname === HOME_DOCUMENT || url.pathname === HOME_DOCUMENT + "index.html")) {
    event.respondWith(openHome(event.request, network));
    return;
  }
  event.respondWith(network.catch(async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    if (event.request.mode !== "navigate") return Response.error();
    const fallback = url.pathname === TOOLS_DOCUMENT ? "./herramientas.html" : "./index.html";
    return (await caches.match(fallback)) ?? Response.error();
  }));
});

async function openHome(request, network) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (!cached) return network.catch(async () => (await cache.match("./index.html")) ?? Response.error());

  // Give an already fast response priority, but render the available app shell on a slow connection.
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(cached), 120);
    network.then(response => {
      clearTimeout(timer);
      resolve(response.ok ? response : cached);
    }, () => {
      clearTimeout(timer);
      resolve(cached);
    });
  });
}
