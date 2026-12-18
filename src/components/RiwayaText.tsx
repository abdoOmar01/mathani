"use client";

import { createPortal } from "react-dom";
import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import { load, riwayaFile, type RiwayaAyah, type RiwayaData } from "@/lib/ayah-data";
import { scrollToAnchor, topAnchor } from "@/components/ScrollToHash";
import { RIWAYAT, SETTINGS_KEY, applySettings, parseSettings, readPref, subscribePrefs, writePref, type RiwayaKey } from "@/lib/prefs";
import { arNum } from "@/lib/quran-text";

/** The riwaya chosen in the reading settings ("hafs" by default, and before hydration). */
export function useRiwaya(): RiwayaKey {
  return useSyncExternalStore(subscribePrefs, () => parseSettings(readPref(SETTINGS_KEY)).riwaya, () => "hafs");
}

export const riwayaName = (key: string) => RIWAYAT.find((r) => r.id === key)?.label ?? key;

/** The surahs' files of a riwaya, once all are loaded (null while loading, or for Hafs). */
function useRiwayaFiles(riwaya: RiwayaKey, surahs: number[]): Map<number, RiwayaData> | null | "error" {
  const key = `${riwaya}:${surahs.join(",")}`;
  const [state, setState] = useState<{ key: string; files: Map<number, RiwayaData> | "error" } | null>(null);
  useEffect(() => {
    if (riwaya === "hafs") return;
    let live = true;
    Promise.all(surahs.map((s) => load<RiwayaData>(riwayaFile(riwaya, s)))).then((all) => {
      if (!live) return;
      const files = new Map<number, RiwayaData>();
      for (const r of all) {
        if (!r.ok) return setState({ key, files: "error" });
        files.set(r.data.surah, r.data);
      }
      setState({ key, files });
    });
    return () => {
      live = false;
    };
    // surahs is part of key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, riwaya]);
  return riwaya === "hafs" || state?.key !== key ? null : state.files;
}

/**
 * One Hafs ayah as another riwaya writes it, in that riwaya's King Fahd font: where an ayah of the
 * riwaya's own count ends, its sign and number; each word read differently from Hafs underlined,
 * and a tap on it shows the Hafs words. `of` is the id of the Hafs AyahText it stands for: the copy
 * and share buttons of that ayah copy this text instead, naming the riwaya (AyahActionsHandler).
 */
export function RiwayaText({ riwaya, ayah, of, className = "" }: { riwaya: string; ayah: RiwayaAyah; of?: string; className?: string }) {
  const [, words, ends, diffs] = ayah;
  const [open, setOpen] = useState<number | null>(null);
  const endAt = new Map(ends);
  const hafsAt = new Map(diffs);
  return (
    <span className={`riwaya-text ${className}`} data-r={riwaya} data-riwaya-of={of} data-name={riwayaName(riwaya)} lang="ar">
      {words.map((w, i) => {
        const hafs = hafsAt.get(i);
        const n = endAt.get(i);
        return (
          <Fragment key={i}>
            {i > 0 && " "}
            {hafs === undefined ? (
              w
            ) : (
              <span
                role="button"
                tabIndex={0}
                className="rw-diff"
                aria-expanded={open === i}
                title={hafs ? `حفص: ${hafs}` : "ليست في رواية حفص"}
                onClick={() => setOpen(open === i ? null : i)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setOpen(open === i ? null : i);
                  }
                }}
              >
                {w}
              </span>
            )}
            {open === i && (
              <span className="rw-note mx-1 rounded bg-surface px-1.5 align-middle font-sans text-xs text-muted">
                {hafs ? (
                  <>
                    حفص: <span className="quran text-base">{hafs}</span>
                  </>
                ) : (
                  "ليست في رواية حفص"
                )}
              </span>
            )}
            {n !== undefined && (
              <>
                {" "}
                <span className="ayah-end" data-n={arNum(n)} role="img" aria-label={`الآية ${arNum(n)} برواية ${riwayaName(riwaya)}`} />
              </>
            )}
          </Fragment>
        );
      })}
    </span>
  );
}

/** Hydrated: the slots rendered on the server can be found (portals go there). */
const useHydrated = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

/**
 * The reader's ayah view (AyahList) in the chosen riwaya: puts each ayah's text in that riwaya into
 * its row's slot (<div class="riwaya-slot" id="rw<ayah id>">), where CSS shows it in place of Hafs's.
 * The rows stay Hafs's (with its tajweed colours and غريب words) for Hafs, and until the files load.
 */
export function RiwayaLayer({ ayahs }: { ayahs: [id: number, surah: number, ayah: number][] }) {
  const riwaya = useRiwaya();
  const hydrated = useHydrated();
  const surahs = [...new Set(ayahs.map(([, s]) => s))];
  const files = useRiwayaFiles(riwaya, surahs);
  if (!hydrated || !files || files === "error") return null;
  return (
    <>
      {ayahs.map(([id, s, a]) => {
        const slot = document.getElementById(`rw${id}`);
        const ayah = files.get(s)?.ayahs[a - 1];
        return slot && ayah ? createPortal(<RiwayaText riwaya={riwaya} ayah={ayah} of={`t${id}`} />, slot, String(id)) : null;
      })}
    </>
  );
}

/** The ayah page: the ayah in the chosen riwaya, below its Hafs text, with a note on what follows Hafs. */
export function RiwayaAyahBox({ surah, ayah, of }: { surah: number; ayah: number; of: string }) {
  const riwaya = useRiwaya();
  const files = useRiwayaFiles(riwaya, [surah]);
  if (riwaya === "hafs") return null;
  const data = files && files !== "error" ? files.get(surah)?.ayahs[ayah - 1] : undefined;
  const own = data?.[2].map(([, n]) => arNum(n)).join("، ");
  return (
    <div className="mt-4 rounded-xl border border-gold/40 bg-background px-4 py-3">
      <p className="text-xs text-muted">
        برواية {riwayaName(riwaya)}
        {own && ` · رقمها في هذه الرواية: ${own}`}
      </p>
      {files === "error" ? (
        <p className="text-sm">تعذّر تحميل نص الرواية. تحقّق من الاتصال.</p>
      ) : data ? (
        <p className="q-row mt-1">
          <RiwayaText riwaya={riwaya} ayah={data} of={of} />
        </p>
      ) : (
        <p className="text-sm text-muted">جارٍ تحميل نص الرواية…</p>
      )}
      <p className="mt-1 text-xs text-muted">
        الكلمات المسطَّرة تخالف فيها الروايةُ حفصًا: اضغط عليها لترى كلمة حفص. أحكام التجويد وعلامات الوقف وغريب الكلمات أدناه
        على رواية حفص.
      </p>
    </div>
  );
}

/** Page view: the mushaf pages are Hafs's, whatever riwaya is chosen; offers the ayah view. */
export function RiwayaPageNote() {
  const riwaya = useRiwaya();
  if (riwaya === "hafs") return null;
  const toAyahs = () => {
    const at = topAnchor();
    const next = { ...parseSettings(readPref(SETTINGS_KEY)), view: "ayahs" as const };
    applySettings(next);
    writePref(SETTINGS_KEY, JSON.stringify(next));
    if (!scrollToAnchor(at)) window.scrollTo({ top: 0 });
  };
  return (
    <p className="riwaya-page-note rounded-xl border border-gold/40 bg-surface px-4 py-2 text-sm">
      صفحات المصحف برواية حفص عن عاصم.{" "}
      <button type="button" onClick={toAyahs} className="text-accent underline">
        اعرض الآيات برواية {riwayaName(riwaya)}
      </button>
    </p>
  );
}
