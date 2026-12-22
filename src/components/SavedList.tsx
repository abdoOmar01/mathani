"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { showToast } from "@/components/AyahActions";
import { readPref, subscribePrefs } from "@/lib/prefs";
import {
  BOOKMARKS_KEY,
  NOTES_KEY,
  exportSaved,
  forget,
  importSaved,
  mergeSaved,
  parseBookmarks,
  parseNotes,
  tafsirHrefOf,
} from "@/lib/saved";
import { arNum } from "@/lib/quran-text";

function useSaved() {
  const rawB = useSyncExternalStore(subscribePrefs, () => readPref(BOOKMARKS_KEY), () => null);
  const rawN = useSyncExternalStore(subscribePrefs, () => readPref(NOTES_KEY), () => null);
  return useMemo(() => mergeSaved(parseBookmarks(rawB), parseNotes(rawN)), [rawB, rawN]);
}

const BookmarkIcon = () => (
  <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="currentColor" aria-hidden>
    <path d="M6 3h12v18l-6-4.5L6 21z" />
  </svg>
);

/**
 * The places the reader saved (bookmarks and ayahs with a note), most recent first. With `limit`
 * (home page) only the latest few and a link to /bookmarks; renders nothing when none are saved.
 */
export function SavedList({ limit }: { limit?: number }) {
  const all = useSaved();
  if (limit !== undefined && !all.length) return null;
  const shown = limit === undefined ? all : all.slice(0, limit);

  return (
    <section className="space-y-3">
      {limit !== undefined && (
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl font-bold">المحفوظات</h2>
          <Link href="/bookmarks" className="text-sm text-accent hover:underline">
            عرض الكل{all.length > limit && ` (${arNum(all.length)})`}
          </Link>
        </div>
      )}
      {!all.length ? (
        <p className="rounded-2xl border border-dashed border-border px-5 py-8 text-center text-sm text-muted">
          لم تحفظ شيئًا بعد. استخدم زر «حفظ» بجانب أي آية أو في أعلى صفحة المصحف، أو أضف ملاحظة في صفحة الآية.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
          {shown.map((e) => {
            const tafsir = tafsirHrefOf(e.key);
            return (
              <li key={e.key} className="flex items-start gap-3 px-4 py-3">
                <span className={`mt-1 ${e.bookmarked ? "text-gold" : "text-muted"}`} title={e.bookmarked ? "محفوظة" : "ملاحظة"}>
                  {e.bookmarked ? <BookmarkIcon /> : <span aria-hidden>✎</span>}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={e.href} className="font-bold hover:text-accent">
                    {e.label}
                  </Link>
                  {e.note && <p className="mt-0.5 line-clamp-3 whitespace-pre-line text-sm text-muted">{e.note}</p>}
                  <div className="mt-1 flex flex-wrap gap-x-3 text-xs">
                    <Link href={e.href} className="text-accent hover:underline">
                      في المصحف
                    </Link>
                    {tafsir && (
                      <Link href={tafsir} className="text-accent hover:underline">
                        التفسير{e.note ? " والملاحظة" : ""}
                      </Link>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const undo = forget(e.key);
                    showToast(e.note ? "حُذف الموضع مع ملاحظته" : "أُزيلت من المحفوظات", { label: "تراجع", run: undo });
                  }}
                  aria-label={`حذف ${e.label}`}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-accent-soft hover:text-foreground"
                >
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Saves the bookmarks and notes to a file, and merges a saved file back in. */
export function SavedBackup() {
  const file = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string>("");

  const download = () => {
    const blob = new Blob([JSON.stringify(exportSaved(), null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `quran-saved-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const upload = async (f: File | undefined) => {
    if (!f) return;
    const r = importSaved(await f.text());
    setStatus(r ? `تم الاستيراد: المواضع المحفوظة ${arNum(r.bookmarks)}، والملاحظات ${arNum(r.notes)}${r.khatma ? "، والختمة" : ""}.` : "هذا الملف ليس نسخة من محفوظات هذا التطبيق.");
    if (file.current) file.current.value = "";
  };

  const btn = "rounded-xl border border-border px-4 py-2 text-sm hover:border-accent";
  return (
    <section className="space-y-2 text-sm">
      <h2 className="font-bold">نسخة احتياطية</h2>
      <p className="text-muted">
        المحفوظات والملاحظات والختمة على هذا الجهاز وهذا المتصفح فقط، وقد تضيع بمسح بيانات المتصفح. احفظ منها نسخة في ملف،
        واستوردها على جهاز آخر (تُدمج مع الموجود).
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={download} className={btn}>
          تصدير إلى ملف
        </button>
        <button type="button" onClick={() => file.current?.click()} className={btn}>
          استيراد من ملف
        </button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => upload(e.target.files?.[0])} />
        <span className="text-muted" role="status">
          {status}
        </span>
      </div>
    </section>
  );
}
