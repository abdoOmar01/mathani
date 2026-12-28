// Offline support: pages and data are cached as they are visited, or all at once from /offline.
// - Build assets (/_next/static, fonts, icons) are immutable → cache first.
// - Pages, their RSC payloads (what a page turn loads: page/3/index.txt, page/3/__next.….txt) and
//   /data/ files → network first, falling back to the cache when there is no network, or when it is
//   slow (SLOW_MS). Once it has been either, saved copies are served straight away for a while
//   (BAD_MS); the network is still asked, and its answer replaces the copy.
// - A page that is neither saved nor to be had → /unavailable.html, under the page's own address.
//
// Copies are kept by path, without the search part: Next.js adds one to every payload it asks for
// (?_rsc=…), and a page reads its own in the browser (the ayah page is one page for every ayah:
// /ayah/?s=2&a=255).
//
// Tafsir text comes from the Quran Foundation, whose terms let device copies keep it only if
// refreshed at least every 7 days when connectivity permits. It lives only in /data/tafsir/ files;
// each cached copy is stamped with the time it was stored, and whenever the network is reachable,
// copies older than 7 days are downloaded again (or deleted if that fails). While offline, the
// last copy keeps working (the terms allow this).
//
// VERSION names the caches: a new one deletes what readers have downloaded (over 100 MB). Changing this
// file is enough for browsers to take the new worker.
const VERSION = "v7";
const STATIC_CACHE = `static-${VERSION}`;
const PAGES_CACHE = `pages-${VERSION}`;
// The site may live under a sub-path (e.g. /quran/ on GitHub Pages): the worker's scope is its root.
const BASE = new URL(self.registration.scope).pathname; // ends with "/"
// Where the page for what cannot be loaded may be: Vercel serves unavailable.html without its extension, and
// has nothing under the file's own name; other hosts the reverse. Kept under the file's name either way.
const UNAVAILABLE = `${BASE}unavailable.html`;
const UNAVAILABLE_AT = [`${BASE}unavailable/`, UNAVAILABLE];
const PRECACHE = [BASE, `${BASE}manifest.webmanifest`, `${BASE}mathani-192.png`];
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const STAMP = "x-sw-cached-at";
const EXPIRING = `${BASE}data/tafsir/`;

/**
 * What a page, a payload or a data file is kept under: its path, a page's always with its last "/". The
 * layout's payload is the same for every mushaf page (checked at every build): kept once, as page 1's.
 */
function keyOf(url) {
  const { origin, pathname } = new URL(url, self.location.origin);
  if (pathname.startsWith(`${BASE}page/`) && pathname.endsWith("/__next._index.txt")) return `${origin}${BASE}page/1/__next._index.txt`;
  return origin + (/\/[^/.]+$/.test(pathname) ? `${pathname}/` : pathname);
}

async function putStamped(request, response) {
  const headers = new Headers(response.headers);
  headers.set(STAMP, String(Date.now()));
  const body = await response.blob();
  const cache = await caches.open(PAGES_CACHE);
  const url = typeof request === "string" ? request : request.url;
  await cache.put(keyOf(url), new Response(body, { status: response.status, statusText: response.statusText, headers }));
  // Copies were once kept with their search part: replaced by this one.
  if (url.includes("?")) await cache.delete(url);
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

/** The scripts, styles and fonts the home page names: on a first visit they were loaded before the worker. */
async function keepHomeAssets() {
  const html = await (await (await caches.open(PAGES_CACHE)).match(keyOf(BASE)))?.text();
  const urls = new Set(html?.match(/\/[^"'\s\\)]*_next\/static\/[^"'\s\\)]+/g));
  const cache = await caches.open(STATIC_CACHE);
  await Promise.allSettled([...urls].map(async (u) => (await cache.match(u)) ?? cache.add(u)));
}

async function keepUnavailable() {
  for (const path of UNAVAILABLE_AT) {
    const response = await fetch(path);
    if (response.ok) return putStamped(UNAVAILABLE, response);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([
      ...PRECACHE.map(async (path) => {
        const response = await fetch(path);
        if (response.ok) await putStamped(path, response);
      }),
      keepUnavailable(),
    ])
      .then(() => keepHomeAssets().catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

/** Mushafs the app no longer offers: a reader who downloaded one has no other way to remove it. */
const REMOVED = ["bazzi", "qunbul", "susi", "shubah"].map((r) => `${BASE}data/riwaya/${r}/`);
async function dropRemoved() {
  const cache = await caches.open(PAGES_CACHE);
  const old = (await cache.keys()).filter(({ url }) => REMOVED.some((path) => new URL(url).pathname.startsWith(path)));
  await Promise.all(old.map((request) => cache.delete(request)));
}

self.addEventListener("activate", (event) => {
  // Old cache versions are deleted (v6 and earlier kept tafsir inside the ayah pages).
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => dropRemoved().catch(() => {}))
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

/**
 * A page's payload (index.txt) out of its saved HTML, which carries the whole of it in its scripts
 * (checked at every build: pipeline/ayah-redirects.ts). So it is not downloaded twice.
 */
async function payloadFromPage(cache, key) {
  const html = await (await cache.match(key.slice(0, -"index.txt".length)))?.text();
  if (!html) return undefined;
  let payload = "";
  for (const [, json] of html.matchAll(/<script>self\.__next_f\.push\((\[1,.*?\])\)<\/script>/gs)) payload += JSON.parse(json)[1];
  return payload ? new Response(payload, { headers: { "content-type": "text/plain; charset=utf-8", [STAMP]: "0" } }) : undefined;
}

async function cachedCopy(request) {
  const cache = await caches.open(PAGES_CACHE);
  const key = keyOf(request.url);
  const copy = await cache.match(key, { ignoreVary: true });
  if (copy) return copy;
  if (key.endsWith("/index.txt")) {
    const payload = await payloadFromPage(cache, key).catch(() => undefined);
    if (payload) return payload;
  }
  // Copies kept with their search part, before keyOf. Ignoring it means going through every file kept:
  // only for a page being opened.
  if (!request.url.includes("?")) return undefined;
  return cache.match(request, { ignoreVary: true, ignoreSearch: request.mode === "navigate" });
}

/** How long the network has before a saved copy is served in its place. */
const SLOW_MS = 1000;
/** How long it has when there is no copy: past this it is taken to be dead, though connected. */
const DEAD_MS = 10_000;
/** How long the network is held to be bad once it has been slow or has failed. */
const BAD_MS = 30_000;
let badAt = -Infinity;
const networkIsBad = () => !navigator.onLine || Date.now() - badAt < BAD_MS;

/** fetch(), noting how the network does. */
async function ask(request) {
  const start = Date.now();
  try {
    const response = await fetch(request);
    if (Date.now() - start < SLOW_MS) badAt = -Infinity;
    return response;
  } catch (err) {
    if (err?.name !== "AbortError") badAt = Date.now(); // aborted: the page no longer wants it
    throw err;
  }
}

/** The network's answer, or undefined if it takes longer than `ms`. Rejects if there is no network. */
async function within(fetched, ms) {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => {
      badAt = Date.now();
      resolve();
    }, ms);
  });
  try {
    return await Promise.race([fetched, late]);
  } finally {
    clearTimeout(timer);
  }
}

async function networkFirst(event, url) {
  const { request } = event;
  const opening = request.mode === "navigate";
  const fetched = ask(request);
  // Stored even if the saved copy has been served by then: the worker is kept alive for it.
  event.waitUntil(
    fetched.then((response) => (response.ok ? putStamped(request, response.clone()).then(refreshExpired) : undefined)).catch(() => {}),
  );
  try {
    // The offline download, which is there to fetch new copies, however long they take.
    if (!opening && request.cache !== "default") return await fetched;
    // The tafsirs wait for the network as long as there may be one: their copies are to be fresh.
    if (!url.pathname.startsWith(EXPIRING)) {
      const response = (networkIsBad() ? undefined : await within(fetched, SLOW_MS)) ?? (await cachedCopy(request));
      if (response) return response;
    }
    const response = await within(fetched, DEAD_MS);
    if (response) return response;
    throw new TypeError("The network did not answer");
  } catch (err) {
    const copy = (await cachedCopy(request)) ?? (opening ? await unavailable() : undefined);
    if (copy) return copy;
    throw err;
  }
}

/** The page shown in place of one that cannot be loaded (src/app/unavailable.html/route.ts). */
async function unavailable() {
  const page = await (await caches.open(PAGES_CACHE)).match(keyOf(UNAVAILABLE));
  return page && new Response(page.body, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
}

/**
 * Next.js starts a page's preload with a HEAD request, to learn whether the page is there or has moved.
 * For a saved page the answer is yes, and so it is with the network slow or gone, so that it goes on to
 * ask for the page's payloads, which may be saved.
 */
async function pageExists(request) {
  const cache = await caches.open(PAGES_CACHE);
  const key = keyOf(request.url);
  if ((await cache.match(key)) ?? (await cache.match(`${key}__next._tree.txt`))) return new Response(null, { status: 200 });
  try {
    const response = await within(ask(request), SLOW_MS);
    if (response) return response;
  } catch {
    // offline
  }
  return new Response(null, { status: 200 });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.pathname.startsWith(`${BASE}api/`)) return; // signing in (api/google.ts): never a saved copy
  if (request.method === "HEAD" && url.origin === self.location.origin && url.pathname.endsWith("/")) {
    event.respondWith(pageExists(request));
    return;
  }
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(isStatic(url) ? cacheFirst(request) : networkFirst(event, url));
});
