/* Service worker: keeps the app itself and cover images on the phone so they aren't downloaded every time.
   Your game data is NOT cached here (the page keeps its own saved copy), so it always refreshes from your sheet. */
const SHELL = "gt-shell-v1", IMGS = "gt-img-v1", MAX_IMGS = 400;
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== IMGS).map(k => caches.delete(k)))).then(() => self.clients.claim())));

async function trim(cache) {
  const keys = await cache.keys();
  if (keys.length > MAX_IMGS) await Promise.all(keys.slice(0, keys.length - MAX_IMGS).map(k => cache.delete(k)));
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (/(^|\.)google\.com$|(^|\.)googleusercontent\.com$/.test(url.hostname) && !/^lh\d/.test(url.hostname)) return; // live data: leave alone

  if (url.origin === location.origin) { // the app itself: open from cache instantly, refresh in the background
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(r => { if (r.ok) caches.open(SHELL).then(c => c.put(req, r.clone())); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (req.destination === "image") { // covers and screenshots: cache first
    e.respondWith(caches.open(IMGS).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      const r = await fetch(req);
      if (r.ok && r.type === "cors") { c.put(req, r.clone()); trim(c); } // never store opaque responses (they count as ~7 MB each)
      return r;
    }));
    return;
  }
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) { // fonts: stale-while-revalidate
    e.respondWith(caches.open(SHELL).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
  }
});
