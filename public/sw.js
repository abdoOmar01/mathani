// Offline support: pages and data are cached as they are visited, or all at once from /offline.
// - Build assets (/_next/static, fonts, icons) are immutable → cache first.
// - Pages, RSC payloads and /data/ files → network first, falling back to the cache when offline.
//   What a page turn waits for (the mushaf pages' RSC payloads, and /data/ but for the tafsirs) also
//   falls back to it when the network is slow (SLOW_MS), and the cached copy is replaced when the
//   answer comes.
//   A page's search part is read in the browser (the ayah page is one page for every ayah:
//   /ayah/?s=2&a=255), so offline any cached copy of the same page serves.
//
// Tafsir text comes from the Quran Foundation, whose terms let device copies keep it only if
// refreshed at least every 7 days when connectivity permits. It lives only in /data/tafsir/ files;
// each cached copy is stamped with the time it was stored, and whenever the network is reachable,
// copies older than 7 days are downloaded again (or deleted if that fails). While offline, the
// last copy keeps working (the terms allow this).
const VERSION = "v7";
const STATIC_CACHE = `static-${VERSION}`;
const PAGES_CACHE = `pages-${VERSION}`;
// The site may live under a sub-path (e.g. /quran/ on GitHub Pages): the worker's scope is its root.
const BASE = new URL(self.registration.scope).pathname; // ends with "/"
const PRECACHE = [BASE, `${BASE}manifest.webmanifest`, `${BASE}mathani-192.png`];
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const STAMP = "x-sw-cached-at";
const EXPIRING = `${BASE}data/tafsir/`;

async function putStamped(request, response) {
  const headers = new Headers(response.headers);
  headers.set(STAMP, String(Date.now()));
  const body = await response.blob();
  const cache = await caches.open(PAGES_CACHE);
  await cache.put(request, new Response(body, { status: response.status, statusText: response.statusText, headers }));
}

let lastPurge = 0;
async function refreshExpired() {
  if (Date.now() - lastPurge < 60 * 60 * 1000) return; // at most hourly
  lastPurge = Date.now();
  const cache = await caches.open(PAGES_CACHE);
  for (const request of await cache.keys()) {
    if (!new URL(request.url).pathname.startsWith(EXPIRING)) continue;
    const res = await cache.match(request);
    const stamped = Number(res?.headers.get(STAMP));
    if (stamped && Date.now() - stamped <= MAX_AGE_MS) continue;
    try {
      const fresh = await fetch(request.url, { cache: "no-cache" });
      if (fresh.ok) {
        await putStamped(request, fresh);
        continue;
      }
    } catch {
      // fall through: an expired copy that cannot be refreshed is not kept
    }
    await cache.delete(request);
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
  // Old cache versions are deleted (v6 and earlier kept tafsir inside the ayah pages).
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isStatic = (url) =>
  url.pathname.startsWith(`${BASE}_next/static/`) || /\.(png|svg|ico|woff2?|otf|ttf)$/.test(url.pathname);

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(STATIC_CACHE)).put(request, response.clone());
  return response;
}

// Pages read their search part in the browser (/ayah/?s=2&a=255, /search/?q=…): any cached copy of
// the same page serves.
const cachedCopy = async (request) => (await caches.match(request)) ?? caches.match(request, { ignoreSearch: true });

// How long the network has before a cached copy is served in its place: less once it has been slow, as
// a page's preload is several requests, one after the other.
const SLOW_MS = 1000;
const STILL_SLOW_MS = 200;
let slowAt = -Infinity;
/** The network's answer, or undefined if it is slow. Rejects if there is no network. */
async function unlessSlow(fetched) {
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(
      () => {
        slowAt = Date.now();
        resolve();
      },
      Date.now() - slowAt < 30_000 ? STILL_SLOW_MS : SLOW_MS,
    );
  });
  try {
    return await Promise.race([fetched, slow]);
  } finally {
    clearTimeout(timer);
  }
}

/** Whether a cached copy may be served while the network is slow, not only when it fails. */
const notWorthWaiting = ({ pathname }, request) =>
  request.cache === "default" && // not the offline download, which is there to fetch new copies
  ((pathname.startsWith(`${BASE}page/`) && pathname.endsWith(".txt")) ||
    (pathname.startsWith(`${BASE}data/`) && !pathname.startsWith(EXPIRING)));

async function networkFirst(event, url) {
  const { request } = event;
  const fetched = fetch(request);
  // Stored even if the cached copy has been served by then: the worker is kept alive for it.
  event.waitUntil(
    fetched.then((response) => (response.ok ? putStamped(request, response.clone()).then(refreshExpired) : undefined)).catch(() => {}),
  );
  try {
    if (notWorthWaiting(url, request)) {
      const response = (await unlessSlow(fetched)) ?? (await cachedCopy(request));
      if (response) return response;
    }
    return await fetched;
  } catch (err) {
    const cached = await cachedCopy(request);
    if (cached) return cached;
    if (request.mode === "navigate") {
      const home = await caches.match(BASE);
      if (home) return home;
    }
    throw err;
  }
}

/**
 * Next.js starts a page's preload with a HEAD request, to learn whether the page is there or has moved.
 * With the network slow or gone, the answer is yes (every mushaf page is there), so that it goes on to
 * ask for the page's payloads, which may be cached.
 */
async function pageExists(request) {
  try {
    const response = await unlessSlow(fetch(request));
    if (response) return response;
  } catch {
    // offline
  }
  return new Response(null, { status: 200 });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method === "HEAD" && url.origin === self.location.origin && url.pathname.startsWith(`${BASE}page/`)) {
    event.respondWith(pageExists(request));
    return;
  }
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(isStatic(url) ? cacheFirst(request) : networkFirst(event, url));
});
