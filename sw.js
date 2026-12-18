/* VODA service worker: makes the site installable and keeps the page shell available offline. */
const CACHE = "voda-v6";
const SHELL = ["/", "/index.html", "/privacy.html", "/terms.html", "/assets/css/site.css", "/assets/js/site.js", "/assets/voda.png", "/assets/voda-base.png", "/assets/voda-eyes.png", "/assets/icon-192.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return; // live data always goes to the network
  // network first, so a new deploy shows up right away; cached copy only when offline
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request).then((m) => m || caches.match("/"))));
});
