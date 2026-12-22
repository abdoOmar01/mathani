"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BASE_PATH, withBase } from "@/lib/base-path";
import { load, type DataManifest } from "@/lib/ayah-data";
import { arNum } from "@/lib/quran-text";

interface Item {
  id: string;
  title: string;
  description: string;
  urls: string[];
  bytes?: number;
  /** Also fetch the scripts, styles and fonts these pages use (so they open offline). */
  assetsFrom?: string[];
}

// Pages that hold no data of their own, so that every part of the app opens offline.
const SHELLS = ["/", "/ayah/", "/search/", "/bookmarks/", "/khatma/", "/tajweed/", "/about/", "/offline/"];

const mb = (bytes: number) => `${arNum(Math.max(0.1, Math.round(bytes / 1e5) / 10))} ميغابايت`;

function itemsOf(m: DataManifest): Item[] {
  const pages = Array.from({ length: 604 }, (_, i) => `/page/${i + 1}/`);
  return [
    {
      id: "quran",
      title: "المصحف وعلوم الآيات",
      description: "صفحات المصحف الـ٦٠٤، وصفحة كل آية بأحكام تجويدها وعلامات الوقف فيها وبياناتها، والبحث.",
      urls: [...SHELLS, ...m.core, ...pages],
      bytes: m.pagesBytes === undefined ? undefined : m.pagesBytes + m.coreBytes,
      assetsFrom: ["/page/1/", "/ayah/", "/"],
    },
    ...m.tafsirs.map((t) => ({
      id: t.id,
      title: t.title,
      description: "يُجدَّد تلقائيًا كل أسبوع عند الاتصال بالإنترنت (شرط مؤسسة القرآن لنصوص التفاسير).",
      urls: t.files,
      bytes: t.bytes,
    })),
    ...(m.riwayat ?? []).map((r) => ({
      id: `riwaya-${r.id}`,
      title: r.title,
      description: "صفحات مصحف الرواية الـ٦٠٤، ونصّها في صفحة كل آية (الإعدادات ← الرواية).",
      urls: r.files,
      bytes: r.bytes,
      assetsFrom: ["/riwaya/"],
    })),
  ];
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

const isCached = async (url: string) => !!(await caches.match(withBase(url)));

/** Removes these URLs from every cache. */
async function removeAll(urls: string[]) {
  const names = await caches.keys();
  for (const name of names.filter((n) => n.startsWith("pages-"))) {
    const cache = await caches.open(name);
    await Promise.all(urls.map((u) => cache.delete(withBase(u))));
  }
}

type Progress = { done: number; total: number; failed: number };

/**
 * Downloads the mushaf and the ayahs' data, and any of the tafsirs, for reading without a
 * connection. The files are fetched through the service worker, which keeps them (public/sw.js).
 */
export function OfflineDownload() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState<boolean | null>(null); // a service worker controls the page
  const [cached, setCached] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<{ id: string; progress: Progress } | null>(null);
  const [usage, setUsage] = useState<number | null>(null);
  const stop = useRef(false);

  const refresh = useCallback(async (list: Item[]) => {
    const counts: Record<string, number> = {};
    for (const it of list) counts[it.id] = (await Promise.all(it.urls.map(isCached))).filter(Boolean).length;
    setCached(counts);
    setUsage((await navigator.storage?.estimate?.())?.usage ?? null);
    return Object.values(counts).reduce((a, b) => a + b, 0);
  }, []);

  useEffect(() => {
    // Set from outside React: whether this browser runs the service worker (production builds).
    const sw = "serviceWorker" in navigator && "caches" in window;
    queueMicrotask(() => setReady(sw && !!navigator.serviceWorker.controller));
    if (sw && !navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then(() => setReady(!!navigator.serviceWorker.controller));
    }
    load<DataManifest>("/data/manifest.json").then((r) => {
      if (!r.ok) return setError(true);
      const list = itemsOf(r.data);
      setItems(list);
      if (sw) refresh(list);
    });
  }, [refresh]);

  const download = async (it: Item) => {
    stop.current = false;
    await navigator.storage?.persist?.().catch(() => false);
    const urls = [...(it.assetsFrom ? await assetsOf(it.assetsFrom).catch(() => []) : []), ...it.urls];
    const progress: Progress = { done: 0, total: urls.length, failed: 0 };
    setBusy({ id: it.id, progress: { ...progress } });
    let next = 0;
    const worker = async () => {
      while (next < urls.length && !stop.current) {
        const u = urls[next++];
        // no-cache: from the network, however slow, not the copy the service worker already has.
        const ok = await fetch(u.startsWith(BASE_PATH + "/_next/") ? u : withBase(u), { cache: "no-cache" }).then((r) => r.ok, () => false);
        progress.done++;
        if (!ok) progress.failed++;
        if (progress.done % 10 === 0 || progress.done === urls.length) setBusy({ id: it.id, progress: { ...progress } });
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    setBusy(null);
    // The service worker stores each file after answering: count until the number settles.
    if (!items) return;
    for (let last = -1, i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const n = await refresh(items);
      if (n === last) break;
      last = n;
    }
  };

  const remove = async (it: Item) => {
    await removeAll(it.urls);
    if (items) refresh(items);
  };

  if (error) return <p className="text-sm">تعذّر تحميل قائمة الملفات. تحقّق من الاتصال ثم أعد تحميل الصفحة.</p>;
  if (ready === false) {
    return (
      <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm">
        القراءة دون اتصال تحتاج إلى أن يعمل التطبيق في الخلفية، وهو لا يعمل بعد في هذه الصفحة. أعد تحميل الصفحة، فإن بقيت
        هذه الرسالة فمتصفحك لا يدعم ذلك (أو تتصفح في وضع خاص).
      </p>
    );
  }
  if (!items || ready === null) return <p className="text-sm text-muted">جارٍ التحضير…</p>;

  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {items.map((it) => {
          const have = cached[it.id] ?? 0;
          const all = have >= it.urls.length;
          const mine = busy?.id === it.id ? busy.progress : null;
          return (
            <li key={it.id} className="rounded-2xl border border-border bg-surface px-4 py-3 space-y-2" data-item={it.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-bold">{it.title}</h2>
                <span className="text-xs text-muted">{it.bytes !== undefined && `نحو ${mb(it.bytes)}`}</span>
              </div>
              <p className="text-sm text-muted">{it.description}</p>
              {mine ? (
                <div className="space-y-1">
                  <progress className="w-full accent-[var(--accent)]" max={mine.total} value={mine.done} />
                  <div className="flex items-center justify-between text-xs text-muted">
                    <span role="status">
                      {arNum(mine.done)} / {arNum(mine.total)}
                      {mine.failed > 0 && ` · تعذّر ${arNum(mine.failed)}`}
                    </span>
                    <button type="button" onClick={() => (stop.current = true)} className="underline">
                      إيقاف
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className={`me-auto text-xs ${all ? "text-accent font-bold" : "text-muted"}`} data-status>
                    {all ? "متاح دون اتصال ✓" : have ? `محفوظ جزئيًا (${arNum(have)} من ${arNum(it.urls.length)})` : "غير محفوظ"}
                  </span>
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => download(it)}
                    className="rounded-xl border border-accent px-3 py-1.5 text-accent hover:bg-accent-soft disabled:opacity-50"
                  >
                    {all ? "تحديث" : have ? "إكمال التنزيل" : "تنزيل"}
                  </button>
                  {have > 0 && (
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => remove(it)}
                      className="rounded-xl border border-border px-3 py-1.5 hover:border-accent disabled:opacity-50"
                    >
                      حذف
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {usage !== null && <p className="text-xs text-muted">المساحة المستخدمة على هذا الجهاز: {mb(usage)}.</p>}
    </div>
  );
}
