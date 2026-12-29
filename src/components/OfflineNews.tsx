"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ProgressBar } from "@/components/ProgressBar";
import { DATA_FORMAT, load, type DataManifest } from "@/lib/ayah-data";
import { download, mushafIsBehind, offlineServerState, offlineState, subscribeOffline, type OfflineItem } from "@/lib/offline";
import { itemsOf, mb } from "@/lib/offline-items";
import { readPref, writePref } from "@/lib/prefs";

/** The DATA_FORMAT whose news the reader closed: that of a later one is shown. */
const DISMISS_KEY = "offline-news-dismissed";

/**
 * On the home page, for a reader who downloaded the mushaf before the app added a science: what they have
 * would open offline without it. Offers its download, which is theirs to start, as it uses their data.
 */
export function OfflineNews() {
  const [item, setItem] = useState<OfflineItem | null>(null);
  const [closed, setClosed] = useState(false);
  const { busy, failed, kept } = useSyncExternalStore(subscribeOffline, offlineState, offlineServerState);

  useEffect(() => {
    if (Number(readPref(DISMISS_KEY)) >= DATA_FORMAT || !navigator.serviceWorker?.controller || !navigator.onLine) return;
    let live = true;
    mushafIsBehind(DATA_FORMAT)
      .then((behind) => (behind ? load<DataManifest>("/data/manifest.json") : undefined))
      .then((r) => {
        // A list saved by an older version does not say what is new.
        if (live && r?.ok) setItem(itemsOf(r.data).find((it) => it.renew && it.renew.format >= DATA_FORMAT) ?? null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (!item || closed) return null;
  const mine = busy?.id === item.id ? busy : null;
  const missed = failed?.id === item.id;
  const now = kept[item.id]; // counted when a download ends
  const done = !mine && !!now && now.have === item.urls.length && !now.old && !now.behind;

  const close = () => {
    if (!done) writePref(DISMISS_KEY, String(DATA_FORMAT));
    setClosed(true);
  };

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm" data-offline-news>
      <div className="min-w-0 flex-1" role="status">
        <p className="font-bold">{done ? "نُزّلت العلوم الجديدة ✓" : "أُضيفت علوم جديدة إلى صفحات الآيات"}</p>
        {mine ? (
          <div className="mt-2">
            <ProgressBar part={mine.done / mine.total} label="ما نُزّل من العلوم الجديدة" />
          </div>
        ) : (
          <p className={`text-xs ${missed ? "text-warn" : "text-muted"}`}>
            {done ? (
              "صارت متاحة دون اتصال."
            ) : missed ? (
              "لم يُحفظ كل شيء. تحقّق من الاتصال ومن المساحة الخالية في جهازك، ثم أكمل من حيث توقّف."
            ) : (
              <>
                نسختك <Link href="/offline" className="underline hover:text-accent">المحفوظة للقراءة دون اتصال</Link> أقدم منها.
                {item.renew?.bytes !== undefined && ` حجم الجديد نحو ${mb(item.renew.bytes)}.`}
              </>
            )}
          </p>
        )}
      </div>
      {!done && !mine && (
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void download(item)}
          className="shrink-0 rounded-full bg-accent text-surface px-4 py-1.5 font-bold disabled:opacity-50"
        >
          {missed ? "إكمال" : "تنزيل"}
        </button>
      )}
      {!mine && (
        <button type="button" onClick={close} aria-label="إغلاق" className="shrink-0 size-8 grid place-items-center rounded-lg text-muted hover:text-foreground hover:bg-accent-soft">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      )}
    </div>
  );
}
