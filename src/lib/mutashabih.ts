// المتشابه اللفظي in the Quran text (Settings.mutashabih): which words of an ayah are in a span
// another ayah shares. Pure helpers, shared by the reader (server-rendered) and the browser.

import { arNum } from "@/lib/quran-text";

/** «في ٣ مواضع», «في ٣١ موضعًا»: a group has at least 3 places. */
export const placesCount = (n: number) => `${arNum(n)} ${n <= 10 ? "مواضع" : "موضعًا"}`;

/**
 * A span of an ayah and what it is, by its index in the surah's data file (/data/mutashabihat/<n>.json):
 * "2.17" is pairs[17] of surah 2, "2g5" its groups[5]. A word's data-mt lists the keys of its spans,
 * each with a * where the word is one of those that differ.
 */
export const mutashabihKey = (surah: number, kind: "p" | "g", index: number) => `${surah}${kind === "p" ? "." : "g"}${index}`;

export function parseMutashabihKey(key: string): { surah: number; kind: "p" | "g"; index: number; differs: boolean } | null {
  const m = /^(\d+)([.g])(\d+)(\*?)$/.exec(key);
  return m ? { surah: Number(m[1]), kind: m[2] === "." ? "p" : "g", index: Number(m[3]), differs: m[4] === "*" } : null;
}

/** A span on an ayah: its words from–to, its key, and the indexes of its words that differ. */
export type MutashabihSpan = [from: number, to: number, key: string, diffs: number[]];

/** For each word index of an ayah, the keys of the spans it is in (space-separated, as its data-mt). */
export function mutashabihWordKeys(spans: MutashabihSpan[]): Record<number, string> {
  const out: Record<number, string> = {};
  for (const [from, to, key, diffs] of spans) {
    for (let w = from; w <= to; w++) {
      const k = diffs.includes(w) ? `${key}*` : key;
      out[w] = out[w] ? `${out[w]} ${k}` : k;
    }
  }
  return out;
}
