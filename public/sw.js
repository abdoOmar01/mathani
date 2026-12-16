// Offline support: pages and data are cached as they are visited.
// - Build assets (/_next/static, fonts, icons) are immutable → cache first.
// - Pages and RSC payloads → network first, falling back to the cache when offline.
//
// Pages contain Quran Foundation tafsir text, which their terms let device copies keep only if
// refreshed at least every 7 days when connectivity permits. So each cached page is stamped with
// the time it was stored, and whenever the network is reachable, copies older than 7 days are
// deleted. While offline, the last copy keeps working (the terms allow this).
const VERSION = "v4";
const STATIC_CACHE = `static-${VERSION}`;
const PAGES_CACHE = `pages-${VERSION}`;
// The site may live under a sub-path (e.g. /quran/ on GitHub Pages): the worker's scope is its root.
const BASE = new URL(self.registration.scope).pathname; // ends with "/"
const PRECACHE = [BASE, `${BASE}manifest.webmanifest`, `${BASE}icon-192.png`];
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const STAMP = "x-sw-cached-at";

async function putStamped(request, response) {
  const headers = new Headers(response.headers);
  headers.set(STAMP, String(Date.now()));
  const body = await response.blob();
  const cache = await caches.open(PAGES_CACHE);
  await cache.put(request, new Response(body, { status: response.status, statusText: response.statusText, headers }));
}

let lastPurge = 0;
async function purgeExpired() {
  if (Date.now() - lastPurge < 60 * 60 * 1000) return; // at most hourly
  lastPurge = Date.now();
  const cache = await caches.open(PAGES_CACHE);
  for (const request of await cache.keys()) {
    const res = await cache.match(request);
    const stamped = Number(res?.headers.get(STAMP));
    if (!stamped || Date.now() - stamped > MAX_AGE_MS) await cache.delete(request);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all(
      PRECACHE.map(async (path) => {
        const response = await fetch(path);
        if (response.ok) await putStamped(path, response);
      }),
    ).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  // Old cache versions (including pages stored before stamping existed) are deleted.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isStatic = (url) =>
  url.pathname.startsWith(`${BASE}_next/static/`) || /\.(png|svg|ico|woff2?)$/.test(url.pathname);

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(STATIC_CACHE)).put(request, response.clone());
  return response;
}

async function networkFirst(event) {
  const { request } = event;
  try {
    const response = await fetch(request);
    if (response.ok) {
      event.waitUntil(putStamped(request, response.clone()).then(purgeExpired));
    }
    return response;
  } catch (err) {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (request.mode === "navigate") {
      const home = await caches.match(BASE);
      if (home) return home;
    }
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(isStatic(url) ? cacheFirst(request) : networkFirst(event));
});
