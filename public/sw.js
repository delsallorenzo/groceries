// Opens the page without a connection: network first, last good copy otherwise. Data is app.js's job.
const FILES = ["/", "/style.css", "/app.js", "/rules.js", "/suse-mono.woff2", "/manifest.json", "/icon.svg"];
self.addEventListener("install", e => e.waitUntil(caches.open("groceries").then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open("groceries").then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => await caches.match(e.request, { ignoreSearch: true }) ?? Response.error()));
});
