"use strict";

const statusCache = "whatseli-notification-status-v1";
const statusUrl = new URL("./notification-status", self.registration.scope);

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("push", event => {
  event.waitUntil((async () => {
    const status = { time: Date.now(), displayed: false };
    const body = "Tienes un mensaje nuevo. Abre WhatsEli para consultarlo.";
    try {
      try {
        await self.registration.showNotification("WhatsEli", {
          body,
          silent: false,
          data: { url: self.registration.scope },
        });
      } catch {
        await self.registration.showNotification("WhatsEli", { body });
      }
      status.displayed = true;
    } finally {
      try {
        const cache = await caches.open(statusCache);
        await cache.put(statusUrl, Response.json(status));
      } catch {}
    }
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = self.registration.scope;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const window of windows) {
      if (window.url.startsWith(url)) {
        await window.focus();
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
