// The sections of the ayah page (AyahView): their order, which of them an ayah has, and which start folded.
// Pure functions, no React.
import type { AyahData, DataMeta } from "./ayah-data.ts";

export type SectionId = "tafsir" | "gharib" | "asbab" | "naskh" | "waqf" | "qiraat" | "mutashabih" | "tajweed" | "info";

/** In the page's order: each one's heading, and its shorter name on the jump chips under the ayah. */
export const SECTIONS: { id: SectionId; title: string; chip: string }[] = [
  { id: "tafsir", title: "التفسير", chip: "التفسير" },
  { id: "gharib", title: "غريب الكلمات", chip: "معاني الكلمات" },
  { id: "asbab", title: "أسباب النزول", chip: "سبب النزول" },
  { id: "naskh", title: "الناسخ والمنسوخ", chip: "الناسخ والمنسوخ" },
  { id: "waqf", title: "الوقف والابتداء", chip: "الوقف" },
  { id: "qiraat", title: "القراءات", chip: "القراءات" },
  { id: "mutashabih", title: "المتشابه اللفظي", chip: "المتشابه" },
  { id: "tajweed", title: "أحكام التجويد", chip: "التجويد" },
  { id: "info", title: "بيانات الآية", chip: "بيانات الآية" },
];

/**
 * Folded until the reader opens or folds a section, from when their own choice stands: the tafsir and what
 * explains the ayah come first and open, and the sciences of its recitation and wording a tap away.
 */
export const FOLDED_AT_FIRST: SectionId[] = ["waqf", "qiraat", "mutashabih", "tajweed", "info"];

/** The sections folded, as saved on the device; those folded at first when nothing (readable) is. */
export function parseFolded(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? "null");
    if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  } catch {
    // unreadable
  }
  return FOLDED_AT_FIRST;
}

/** What an ayah may not have, as the line after the sections names it. */
const ABSENT: Partial<Record<SectionId, string>> = {
  gharib: "كلمات غريبة",
  asbab: "سبب نزول",
  naskh: "دعوى نسخ",
  mutashabih: "متشابه لفظي",
};

/**
 * The sections an ayah has something in, and the names of what it has nothing of. A saved copy older than
 * the app (`stale`) may only not know of a science: nothing is then said to be absent, and a science whose
 * book the copy does not name is left out.
 */
export function sectionsOf(ayah: AyahData, meta: DataMeta, stale: boolean): { shown: SectionId[]; absent: string[] } {
  // Copies from before a field lack it, whatever the types say.
  const m = meta as Partial<DataMeta>;
  const has: Record<SectionId, unknown> = {
    tafsir: true,
    gharib: (ayah as Partial<AyahData>).gharib?.length,
    asbab: m.nuzulBooks && ayah.nuzul?.[0],
    naskh: m.nuzulBooks && ayah.nuzul?.[1],
    // The mushaf's marks are there without the book, but the section speaks for both.
    waqf: m.waqfBook && (!stale || ayah.stops),
    qiraat: m.qiraat && m.riwayat,
    mutashabih: m.mutashabihBook && ayah.mutashabih && ayah.mutashabih[0] + ayah.mutashabih[1],
    tajweed: true,
    info: true,
  };
  const ids = SECTIONS.map((s) => s.id);
  return {
    shown: ids.filter((id) => has[id]),
    absent: stale ? [] : ids.flatMap((id) => (has[id] ? [] : (ABSENT[id] ?? []))),
  };
}
