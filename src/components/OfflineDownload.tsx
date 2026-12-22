"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ProgressBar } from "@/components/ProgressBar";
import { load, type DataManifest } from "@/lib/ayah-data";
import {
  download,
  offlineServerState,
  offlineState,
  refreshOffline,
  removeOffline,
  stopDownload,
  subscribeOffline,
  type OfflineItem,
  type OfflineState,
} from "@/lib/offline";
import { arNum } from "@/lib/quran-text";

// Pages that hold no data of their own, so that every part of the app opens offline.
const SHELLS = ["/", "/ayah/", "/search/", "/bookmarks/", "/khatma/", "/tajweed/", "/about/", "/offline/"];

const mb = (bytes: number) => `${arNum(Math.max(0.1, Math.round(bytes / 1e5) / 10))} ميغابايت`;

/** «ملف»، «٣ ملفات»، «١١ ملفًا»، «١٠٠ ملف». */
const filesOf = (n: number) =>
  n === 1 ? "ملف واحد" : n === 2 ? "ملفان" : `${arNum(n)} ${n % 100 >= 11 ? "ملفًا" : n % 100 >= 3 ? "ملفات" : "ملف"}`;

function itemsOf(m: DataManifest): OfflineItem[] {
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
      // The reader's page is every riwaya's: kept with the scripts it needs, not counted or removed with one.
      urls: r.files.filter((f) => f !== "/riwaya/"),
      bytes: r.bytes,
      assetsFrom: ["/riwaya/"],
    })),
  ];
}

const MAIN = "rounded-xl border border-accent px-3 py-1.5 text-accent hover:bg-accent-soft disabled:opacity-50";
const SIDE = "rounded-xl border border-border px-3 py-1.5 hover:border-accent disabled:opacity-50";

/** One download: what is kept of it on the device, and its buttons. */
function Item({ it, state }: { it: OfflineItem; state: OfflineState }) {
  const total = it.urls.length;
  const { have, old } = state.kept[it.id] ?? { have: 0, old: 0 };
  const mine = state.busy?.id === it.id ? state.busy : null;
  const failed = state.failed?.id === it.id ? state.failed.files : 0;
  const all = have >= total;
  const updating = all && old > 0; // an update that was cut short: the rest are the copies from before it
  const done = mine ? mine.done : have - old;
  return (
    <li className="rounded-2xl border border-border bg-surface px-4 py-3 space-y-2" data-item={it.id}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold">{it.title}</h2>
        <span className="text-xs text-muted">{it.bytes !== undefined && `نحو ${mb(it.bytes)}`}</span>
      </div>
      <p className="text-sm text-muted">{it.description}</p>
      {(mine || updating || (have > 0 && !all)) && (
        <div className="space-y-1.5 pt-1 text-xs text-muted" data-progress>
          <ProgressBar part={done / total} label={`ما نُزّل من ${it.title}`} />
          <div className="flex items-center justify-between gap-2 tabular-nums">
            <span>
              {arNum(done)} من {filesOf(total)}
            </span>
            <span>{arNum(Math.floor((done / total) * 100))}٪</span>
          </div>
        </div>
      )}
      {failed > 0 && (
        <p role="alert" className="text-xs leading-6 text-warn">
          لم يُحفظ كل شيء (بقي {filesOf(failed)}). تحقّق من الاتصال ومن المساحة الخالية في جهازك، ثم أكمل من حيث توقّف.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span role="status" className={`me-auto text-xs ${all && !mine ? "text-accent font-bold" : "text-muted"}`} data-status>
          {mine ? "جارٍ التنزيل…" : all ? "متاح دون اتصال ✓" : have ? "محفوظ جزئيًا" : "غير محفوظ"}
          {!mine && updating && <span className="font-normal text-muted"> · لم يكتمل التحديث</span>}
        </span>
        {mine ? (
          <button type="button" onClick={stopDownload} className={SIDE}>
            إيقاف
          </button>
        ) : (
          <>
            <button type="button" disabled={!!state.busy} onClick={() => download(it)} className={MAIN}>
              {updating ? "إكمال التحديث" : all ? "تحديث" : have ? "إكمال التنزيل" : "تنزيل"}
            </button>
            {have > 0 && (
              <button type="button" disabled={!!state.busy} onClick={() => removeOffline(it)} className={SIDE}>
                حذف
              </button>
            )}
          </>
        )}
      </div>
    </li>
  );
}

/**
 * Downloads the mushaf and the ayahs' data, and any of the tafsirs, for reading without a
 * connection (src/lib/offline.ts).
 */
export function OfflineDownload() {
  const state = useSyncExternalStore(subscribeOffline, offlineState, offlineServerState);
  const [items, setItems] = useState<OfflineItem[] | null>(null);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState<boolean | null>(null); // a service worker controls the page

  useEffect(() => {
    // Set from outside React: whether this browser runs the service worker (production builds).
    const sw = "serviceWorker" in navigator && "caches" in window;
    queueMicrotask(() => setReady(sw && !!navigator.serviceWorker.controller));
    if (sw && !navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then(() => setReady(!!navigator.serviceWorker.controller));
    }
    load<DataManifest>("/data/manifest.json").then(async (r) => {
      if (!r.ok) return setError(true);
      const list = itemsOf(r.data);
      // Counted before they are shown, so that nothing kept is first said to be missing.
      if (sw) await refreshOffline(list).catch(() => {});
      setItems(list);
    });
  }, []);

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
        {items.map((it) => (
          <Item key={it.id} it={it} state={state} />
        ))}
      </ul>
      {state.usage !== null && <p className="text-xs text-muted">المساحة المستخدمة على هذا الجهاز: {mb(state.usage)}.</p>}
    </div>
  );
}
