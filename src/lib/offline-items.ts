// The downloads offered for reading offline, from the list of the site's files (/data/manifest.json).
import type { DataManifest } from "./ayah-data.ts";
import { SHELLS, mushafFiles, type OfflineItem } from "./offline.ts";
import { arNum } from "./quran-text.ts";

/** «١٣٫٤ ميغابايت» */
export const mb = (bytes: number) => `${arNum(Math.max(0.1, Math.round(bytes / 1e5) / 10))} ميغابايت`;

/** What can be downloaded (/offline): the mushaf with the ayahs' data, each tafsir, each riwaya. */
export function itemsOf(m: DataManifest): OfflineItem[] {
  return [
    {
      id: "quran",
      title: "المصحف وعلوم الآيات",
      description: "صفحات المصحف الـ٦٠٤، وصفحة كل آية بأحكام تجويدها وعلامات الوقف فيها وبياناتها، والبحث.",
      urls: [...SHELLS, ...m.core, ...mushafFiles(m.pagePayloads)],
      bytes: m.pagesBytes === undefined || m.coreBytes === undefined ? undefined : m.pagesBytes + m.coreBytes,
      assetsFrom: ["/page/1/", ...SHELLS],
      // Without the format: a list saved by an older version, which knows of nothing new.
      renew: m.format ? { urls: [...SHELLS, ...m.core], format: m.format, bytes: m.coreBytes } : undefined,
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
