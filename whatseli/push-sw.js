"use strict";
self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("push",e=>{e.waitUntil(self.registration.showNotification("WhatsEli",{body:"Tienes un mensaje nuevo. Abre WhatsEli para consultarlo.",tag:"whatseli-message",renotify:true,silent:false,data:{url:new URL("./",self.registration.scope).href}}));});
self.addEventListener("notificationclick",e=>{e.notification.close();e.waitUntil((async()=>{const url=new URL("./",self.registration.scope).href;const list=await self.clients.matchAll({type:"window",includeUncontrolled:true});for(const c of list){if(c.url.startsWith(self.registration.scope)){await c.focus();return;}}await self.clients.openWindow(url);})());});