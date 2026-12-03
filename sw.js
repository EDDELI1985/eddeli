const CACHE_NAME = "eddeli-shell-v46";
const APP_SHELL = ["./", "./index.html", "./manifest.webmanifest", "./herramientas.html", "./herramientas.css", "./herramientas.js", "./icon.svg", "./icon-512.png", "./language.js?v=20261113-language-syntax-fix-1", "./lash-visual-library.js?v=20261113-part1-visual-1", "./lash-course-content.js?v=20261113-part1-content-1", "./lash-course-enhancements.js?v=20261113-part1-diagrams-1", "./lash-academic-library.js?v=20261114-illustrations-1", "./lash-material-catalog.js?v=20261114-styles-2"];
const TOOLS_DOCUMENT = new URL("./herramientas.html", self.registration.scope).pathname;
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith("eddeli-shell-") && key !== CACHE_NAME).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(fetch(event.request, {cache: "no-store"}).then(response => {
    if (response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)); }
    return response;
  }).catch(async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    if (event.request.mode !== "navigate") return Response.error();
    const fallback = url.pathname === TOOLS_DOCUMENT ? "./herramientas.html" : "./index.html";
    return (await caches.match(fallback)) ?? Response.error();
  }));
});
