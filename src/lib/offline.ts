// The offline download (/offline): what of the mushaf, the tafsirs and the riwayat is kept on the
// device, and the download of the rest. The files are fetched through the service worker, which
// stores each as it comes (public/sw.js), so a download that was cut short goes on from there.
//
// The state is the module's, not a component's: a download goes on, and is still shown on the way
// back, while the reader opens other pages of the app.
import { BASE_PATH, withBase } from "./base-path.ts";
import { readPref, writePref } from "./prefs.ts";

export interface OfflineItem {
  id: string;
  title: string;
  description: string;
  urls: string[];
  bytes?: number;
  /** Also fetch the scripts, styles and fonts these pages use (so they open offline). */
  assetsFrom?: string[];
}

export interface OfflineState {
  /** Each item's files: how many are kept, and how many of them an unfinished update has still to renew. */
  kept: Record<string, { have: number; old: number }>;
  /** The download that is running. */
  busy: { id: string; done: number; total: number } | null;
  /** The last download, if it ended with files that could not be fetched or stored. */
  failed: { id: string; files: number } | null;
  /** Bytes the app takes on the device, if the browser says. */
  usage: number | null;
}

/** When each item's unfinished update began (localStorage), as ms: copies stored before are renewed. */
const UPDATES_KEY = "offline-updates";
/** The header the service worker puts on its copies: when each was stored (STAMP in public/sw.js). */
const STAMP = "x-sw-cached-at";
const AT_ONCE = 6;

// Pages that hold no data of their own, so that every part of the app opens offline.
export const SHELLS = [
  "/", "/ayah/", "/search/", "/bookmarks/", "/khatma/", "/tajweed/", "/qiraat/", "/mutashabihat/", "/about/", "/offline/",
];
/**
 * The mushaf's 604 pages: the HTML that opens each, and what a turn to it loads (`payloads`, file names);
 * and once, the layout around them, which is the same for all (keyOf in public/sw.js).
 */
export const mushafFiles = (payloads: string[] = []) => [
  ...Array.from({ length: 604 }, (_, i) => ["", ...payloads].map((f) => `/page/${i + 1}/${f}`)).flat(),
  ...(payloads.length ? ["/page/1/__next._index.txt"] : []),
];

/** The files still to download: those not stored, and in an update those stored before it began. */
export const pendingOf = (urls: string[], storedAt: ReadonlyMap<string, number>, since = 0) =>
  urls.filter((u) => !((storedAt.get(u) ?? -1) >= since));

export function parseUpdates(raw: string | null): Record<string, number> {
  try {
    const entries = Object.entries(JSON.parse(raw ?? "{}") ?? {});
    return Object.fromEntries(entries.filter((e): e is [string, number] => typeof e[1] === "number"));
  } catch {
    return {};
  }
}

const updates = () => parseUpdates(readPref(UPDATES_KEY));
function setUpdate(id: string, since: number | null) {
  const all = updates();
  if (since === null) {
    if (!(id in all)) return;
    delete all[id];
  } else all[id] = since;
  writePref(UPDATES_KEY, JSON.stringify(all));
}

const NOTHING: OfflineState = { kept: {}, busy: null, failed: null, usage: null };
let state = NOTHING;
let stopping = false;
const listeners = new Set<() => void>();
function set(next: Partial<OfflineState>) {
  state = { ...state, ...next };
  for (const fn of listeners) fn();
}
export function subscribeOffline(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
export const offlineState = () => state;
export const offlineServerState = () => NOTHING;

const pageCaches = async () => (await caches.keys()).filter((n) => n.startsWith("pages-"));

/**
 * The files the service worker keeps, by URL (without the site's sub-path). When each was stored is
 * read only for `stamped`, as it means opening the copy; the others get 0.
 */
async function storedFiles(stamped: string[]) {
  const stored = new Map<string, number>();
  for (const name of await pageCaches()) {
    const cache = await caches.open(name);
    for (const { url } of await cache.keys()) {
      const { origin, pathname, search } = new URL(url);
      if (origin === location.origin && pathname.startsWith(`${BASE_PATH}/`)) stored.set(pathname.slice(BASE_PATH.length) + search, 0);
    }
    await Promise.all(
      stamped.map(async (u) => {
        const at = stored.has(u) && Number((await cache.match(withBase(u)))?.headers.get(STAMP));
        if (at) stored.set(u, at);
      }),
    );
  }
  return stored;
}

/** Counts what is kept of each item again; an update with nothing left to renew is over. */
export async function refreshOffline(items: OfflineItem[]) {
  const since = updates();
  const stored = await storedFiles(items.filter((it) => it.id in since).flatMap((it) => it.urls));
  const kept = { ...state.kept };
  for (const it of items) {
    const missing = pendingOf(it.urls, stored).length;
    const pending = pendingOf(it.urls, stored, since[it.id]).length;
    if (it.id in since && pending === 0) setUpdate(it.id, null);
    kept[it.id] = { have: it.urls.length - missing, old: pending - missing };
  }
  set({ kept, usage: (await navigator.storage?.estimate?.().catch(() => undefined))?.usage ?? null });
}

/** URLs of the build's scripts, styles and fonts that a page uses. */
async function assetsOf(pages: string[]): Promise<string[]> {
  const found = new Set<string>();
  const pattern = new RegExp(`${BASE_PATH}/_next/static/[^"'\\s\\\\)]+`, "g");
  for (const p of pages) {
    const html = await (await fetch(withBase(p))).text();
    for (const [u] of html.matchAll(pattern)) found.add(u);
  }
  // Fonts are named in the style sheets, relative to them.
  for (const css of [...found].filter((u) => u.endsWith(".css"))) {
    const text = await (await fetch(css)).text();
    for (const [, u] of text.matchAll(/url\(([^)]+)\)/g)) {
      const abs = new URL(u.replace(/["']/g, ""), new URL(css, location.origin)).pathname;
      if (abs.includes("/_next/static/")) found.add(abs);
    }
  }
  return [...found];
}

/** Runs `job` on every URL, a few at a time, until all are done or the reader stops the download. */
async function each(urls: string[], job: (url: string) => Promise<void>) {
  let next = 0;
  const worker = async () => {
    while (next < urls.length && !stopping) await job(urls[next++]);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
}

/** Fetches a file whole, from the network however slow. False if it did not come. */
async function fetchNew(url: string) {
  try {
    const response = await fetch(withBase(url), { cache: "no-cache" });
    await response.arrayBuffer();
    // Without a connection the service worker answers with the copy it has: that is not a new one.
    return response.ok && !response.headers.has(STAMP);
  } catch {
    return false;
  }
}

/**
 * Downloads the files of an item that are not on the device yet. With all of them there, or an update
 * of them unfinished, it renews them: those the update has already renewed are left alone.
 */
export async function download(it: OfflineItem) {
  if (state.busy) return;
  stopping = false;
  const total = it.urls.length;
  set({ busy: { id: it.id, done: 0, total }, failed: null });
  try {
    await navigator.storage?.persist?.().catch(() => false);
    let since: number | undefined = updates()[it.id];
    let pending = pendingOf(it.urls, await storedFiles(since ? it.urls : []), since);
    if (!pending.length) {
      since = Date.now();
      setUpdate(it.id, since);
      pending = it.urls;
    }
    let done = total - pending.length;
    set({ busy: { id: it.id, done, total } });

    // First what the pages need to open, which is not counted among the item's files. The service
    // worker answers with what it has of it: these files never change.
    if (it.assetsFrom) await each(await assetsOf(it.assetsFrom), async (u) => void (await (await fetch(u)).arrayBuffer()));
    let shown = done;
    await each(pending, async (u) => {
      if (await fetchNew(u)) done++;
      if (done - shown < total / 200 && done < total) return;
      shown = done;
      set({ busy: { id: it.id, done, total } });
    });

    // The service worker stores a file a moment after answering: wait until the number settles.
    for (let last = -1, i = 0; i < 30; i++) {
      const left = pendingOf(it.urls, await storedFiles(since ? it.urls : []), since).length;
      if (!left || left === last) break;
      last = left;
      await new Promise((r) => setTimeout(r, 500));
    }
  } catch {
    // The connection was lost before the files, or the storage cannot be read: told below.
  }
  await refreshOffline([it]).catch(() => {});
  const { have, old } = state.kept[it.id] ?? { have: 0, old: 0 };
  const left = total - have + old;
  set({ busy: null, failed: left && !stopping ? { id: it.id, files: left } : null });
}

/** Stops the download: what has been stored stays, and the next one goes on from there. */
export const stopDownload = () => {
  stopping = true;
};

/**
 * Keeps the HTML of pages (`hrefs`, without the site's sub-path), if it is not kept yet. A page turned to
 * was loaded as payloads alone, with which it cannot be opened again offline (a reload, the app reopened,
 * "back"). As for those, the neighbours of the page being read are kept before they are turned to.
 */
export async function keepPages(hrefs: string[]) {
  if (!navigator.serviceWorker?.controller || !navigator.onLine) return;
  const paths = new Set(hrefs.map((h) => new URL(withBase(h), location.origin).pathname.replace(/\/?$/, "/")));
  const names = await pageCaches();
  for (const path of paths) {
    const kept = await Promise.all(names.map(async (n) => (await caches.open(n)).match(path)));
    if (!kept.some(Boolean)) await (await fetch(path)).arrayBuffer(); // the service worker stores it
  }
}

/** Removes an item's files from the device. */
export async function removeOffline(it: OfflineItem) {
  for (const name of await pageCaches()) {
    const cache = await caches.open(name);
    await Promise.all(it.urls.map((u) => cache.delete(withBase(u))));
  }
  setUpdate(it.id, null);
  if (state.failed?.id === it.id) set({ failed: null });
  await refreshOffline([it]);
}
