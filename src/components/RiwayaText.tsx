"use client";

import { Fragment, useEffect, useState } from "react";
import { QuranWord } from "@/components/AyahText";
import { RiwayaPageLink, useRiwaya } from "@/components/RiwayaRedirect";
import { load, riwayaFile, type RiwayaAyah, type RiwayaData } from "@/lib/ayah-data";
import { RIWAYAT, type RiwayaKey } from "@/lib/prefs";
import { arNum } from "@/lib/quran-text";

export const riwayaName = (key: string) => RIWAYAT.find((r) => r.id === key)?.label ?? key;

/** A surah's file of a riwaya (null while loading, or for Hafs). */
function useRiwayaFile(riwaya: RiwayaKey, surah: number): RiwayaData | null | "error" {
  const key = `${riwaya}:${surah}`;
  const [state, setState] = useState<{ key: string; file: RiwayaData | "error" } | null>(null);
  useEffect(() => {
    if (riwaya === "hafs") return;
    let live = true;
    load<RiwayaData>(riwayaFile(riwaya, surah)).then((r) => live && setState({ key, file: r.ok ? r.data : "error" }));
    return () => {
      live = false;
    };
  }, [key, riwaya, surah]);
  return riwaya === "hafs" || state?.key !== key ? null : state.file;
}

/**
 * One Hafs ayah as another riwaya writes it, in that riwaya's King Fahd font: where an ayah of the
 * riwaya's own count ends, its sign and number; each word read differently from Hafs underlined
 * (solid for farsh, dotted for usul), and a tap on it shows the Hafs words. `of` is the id of the
 * Hafs AyahText it stands for: the copy and share buttons of that ayah copy this text instead, naming
 * the riwaya (AyahActionsHandler).
 */
export function RiwayaText({ riwaya, ayah, of, className = "" }: { riwaya: string; ayah: RiwayaAyah; of?: string; className?: string }) {
  const [, words, ends, diffs] = ayah;
  const [open, setOpen] = useState<number | null>(null);
  const endAt = new Map(ends);
  const diffAt = new Map(diffs.map(([w, hafs, kind]) => [w, { hafs, kind }]));
  return (
    <span className={`riwaya-text ${className}`} data-r={riwaya} data-riwaya-of={of} data-name={riwayaName(riwaya)} lang="ar">
      {words.map((w, i) => {
        const diff = diffAt.get(i);
        const n = endAt.get(i);
        return (
          <Fragment key={i}>
            {i > 0 && " "}
            {diff === undefined ? (
              w
            ) : (
              <span
                role="button"
                tabIndex={0}
                className="rw-diff"
                data-kind={diff.kind}
                aria-expanded={open === i}
                title={diff.hafs ? `حفص: ${diff.hafs}` : "ليست في رواية حفص"}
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
            {open === i && diff && (
              <span className="rw-note mx-1 rounded bg-surface px-1.5 align-middle font-sans text-xs text-muted">
                {diff.hafs ? (
                  <>
                    حفص: <span className="quran text-base"><QuranWord text={diff.hafs} /></span>
                  </>
                ) : (
                  "ليست في رواية حفص"
                )}
                {diff.kind === "usul" ? " · من الأصول" : " · من الفرش"}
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

/** The ayah page: the ayah in the chosen riwaya, below its Hafs text, with a note on what follows Hafs. */
export function RiwayaAyahBox({ surah, ayah, of }: { surah: number; ayah: number; of: string }) {
  const riwaya = useRiwaya();
  const file = useRiwayaFile(riwaya, surah);
  if (riwaya === "hafs") return null;
  const data = file && file !== "error" ? file.ayahs[ayah - 1] : undefined;
  const own = data?.[2].map(([, n]) => arNum(n)).join("، ");
  return (
    <div className="mt-4 rounded-xl border border-gold/40 bg-background px-4 py-3">
      <p className="flex flex-wrap justify-between gap-x-3 text-xs text-muted">
        <span>
          برواية {riwayaName(riwaya)}
          {own && ` · رقمها في هذه الرواية: ${own}`}
        </span>
        <RiwayaPageLink riwaya={riwaya} surah={surah} ayah={ayah} />
      </p>
      {file === "error" ? (
        <p className="text-sm">تعذّر تحميل نص الرواية. تحقّق من الاتصال.</p>
      ) : data ? (
        <p className="q-row mt-1">
          <RiwayaText riwaya={riwaya} ayah={data} of={of} />
        </p>
      ) : (
        <p className="text-sm text-muted">جارٍ تحميل نص الرواية…</p>
      )}
      <p className="mt-1 text-xs text-muted">
        الكلمات المسطَّرة تخالف فيها الروايةُ حفصًا (بخط متصل في الفرش، ومنقَّط في الأصول): اضغط عليها لترى كلمة حفص. أحكام
        التجويد وعلامات الوقف وغريب الكلمات أدناه على رواية حفص.
      </p>
    </div>
  );
}
