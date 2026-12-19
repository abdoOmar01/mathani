// Cross-checks «البدور الزاهرة» against the printed riwayat (data/quran.db, after build-db):
// node pipeline/qiraat-audit.ts [count]
//
// For each farsh item split into readings, a rawi with a printed text should read as Hafs exactly when
// the ruling puts him with Hafs. A mismatch is an item placed on the wrong words, a ruling split
// wrongly, or a difference the texts' comparison (pipeline/riwayat.ts readingKey) does not see.
import { DatabaseSync } from "node:sqlite";
import { DB_PATH } from "./common.ts";
import { readingKey } from "./riwayat.ts";

export interface Mismatch {
  at: string;
  headword: string;
  rawi: string;
  book: "as-hafs" | "differs";
  /**
   * Why it is no error: "usul", the texts differ from Hafs only in what the rawi's usul change (see
   * withoutUsul); "waqf", the reading is one in waqf, which texts written for wasl do not show; or the
   * reason given by hand in EXPLAINED.
   */
  why?: string;
}

// The texts show the tanwin as Hafs's mushaf does, not the vowel it takes before a hamzat al-wasl
// with a damma («فَتِيلًا ٱنظُرۡ»: «فتيلَنِ انظر» or «فتيلَنُ انظر»), which no printed text writes.
const TANWIN = "التنوين قبل همزة الوصل يكسر أو يضم وصلا، ولا يكتب حركته مصحف";
// Qalun's text (Quran.ws) writes «أَنَا» with a bare alef in all its 49 places, whether he reads the alef
// in wasl or not; Warsh's writes «أَنَآ» where he does.
const QALUN_ANA = "نص قالون يكتب «أنا» بألف مجردة في مواضعها كلها، ولا يميز ما تثبت فيه وصلا";

/**
 * Mismatches the texts cannot settle, by item ("surah:ayah headword") and the rawis concerned: each was
 * checked against the book and the texts. A rawi of an item that is not listed here and does not match
 * fails the checks, and so does an entry that no longer matches a mismatch.
 */
export const EXPLAINED: Record<string, { rawis: string[]; why: string }> = {
  "4:49 فتيلا انظر": { rawis: ["qalun", "warsh", "bazzi", "qunbul"], why: TANWIN },
  "6:65 بعض انظر": { rawis: ["qalun", "warsh", "bazzi", "qunbul"], why: TANWIN },
  "12:8 مبين اقتلوا": { rawis: ["qalun", "warsh", "bazzi", "qunbul"], why: TANWIN },
  "17:20 محظورا انظر": { rawis: ["qalun", "warsh", "bazzi", "qunbul"], why: TANWIN },
  "38:41 وعذاب اركض": { rawis: ["qalun", "warsh", "bazzi", "qunbul"], why: TANWIN },
  "50:33 منيب ادخلوها": { rawis: ["qalun", "warsh", "bazzi", "qunbul"], why: TANWIN },
  "2:258 أنا أحيي": { rawis: ["qalun"], why: QALUN_ANA },
  "6:163 وأنا أول": { rawis: ["qalun"], why: QALUN_ANA },
  "12:69 أنا أخوك": { rawis: ["qalun"], why: QALUN_ANA },
  "27:39 أنا آتيك معا": { rawis: ["qalun"], why: QALUN_ANA },
  "40:42 وأنا أدعوكم": { rawis: ["qalun"], why: QALUN_ANA },
  "43:81 فأنا أول": { rawis: ["qalun"], why: QALUN_ANA },
  // Words of the item that another item rules on: the texts show that reading, not this item's.
  "3:181 سنكتب ما قالوا وقتلهم الأنبياء بغير حق ونقول": { rawis: ["qalun", "warsh"], why: "«الأنبئاء» بالهمز لنافع، وحكمه في بند 3:112 («والأنبياء لا يخفى»)" },
  "5:45 والعين والأنف والأذن والسن والجروح": { rawis: ["qalun", "warsh"], why: "«الأذْن» بإسكان الذال لنافع، وحكمه في البند التالي «والأذن بالأذن»" },
  "33:33 وقرن في بيوتكن": { rawis: ["qalun", "shuba"], why: "«بِيوتكن» بكسر الباء لقالون وشعبة، وحكمه في بند 2:189 «البيوت»" },
  // What the texts do not write.
  "36:1 يس والقرآن": { rawis: ["warsh", "shuba"], why: "إدغام نون «يس» في الواو لا يكتب في النصين (حروف الفواتح بلا علامة له)" },
  "37:36 أئنا": { rawis: ["warsh"], why: "نص ورش يكتب «أَئِنَّا» بياء مهموزة في مواضعها السبعة ولا يعلم تسهيله الهمزة الثانية" },
  "76:4 وسلاسل": { rawis: ["duri-abu-amr", "susi"], why: "نصا الدوري والسوسي يعلمان الألف «سَلَٰسِلَا۠» لثبوتها وقفا عند أبي عمرو، ونص حفص «سَلَٰسِلَاْ» (له الوجهان وقفا)؛ ويحذفونها كلهم وصلا كما في الكتاب" },
};

/**
 * The words as read, less what the riwayat's own rules (usul) change in them, which the book's farsh
 * rulings leave to their chapters («وقد تقدم ما فيه لورش من حيث البدل»): the sila of mim al-jam' and of
 * the pronoun's ha, a hamza eased, changed or dropped, the imala and taqlil dot in place of a fatha, and a
 * word's last vowel (al-Susi's idgham, Warsh's naql). Only for a rawi the book puts with Hafs.
 */
export function withoutUsul(text: string): string {
  const V = "[\\u064B-\\u0650]";
  return text
    .split(/\s+/)
    .map((w) =>
      readingKey(w)
        .replace(/\u06E0/g, "") // an alef read in waqf only, against one written bare (Warsh's naql «إِنَ ࡰنَا»)
        .replace(/([مه])\u064F\u0651?و$|(ه)\u0650ي$/, "$1$2") // «عَلَيۡهِمُۥ», «إِلَيۡهِۦ»
        .replace(new RegExp(`^((?:[وفبك]${V}?)?)ال${V}?(?:ء${V}?)?ا?`), "$1ال") // naql after the article: «ٱلۡأَرۡضِ», «لَارۡضِ»
        .replace(/قُرَ?ءَ?ا/g, "قُرا") // «ٱلۡقُرۡءَان»: Ibn Kathir's naql, «ٱلۡقُرَان» wherever it is
        .replace(/س(?=[\u064B-\u0650]?را?[\u064B-\u0650]?ا?ط)/g, "ص") // «ٱلسِّرَاطَ»: Qunbul's sin (and Khalaf's ishmam), his usul
        .replace(/([ذثد])ت([\u064B-\u0650]?)\u0651/g, "$1ت$2") // idgham into the ta: «لَتَّخَذتَّ», «لَبِثتُّمۡ»
        .replace(/ء(?=ا)/g, "ء\u064E") // a hamza before an alef has a vowel, if an imala dot took its place: «وَنَـٜٔا»
        .replace(new RegExp(`([وي])ء(?!${V})`, "g"), "$1") // ibdal of a hamza without a vowel: «يُؤۡمِنُونَ», «يُومِنُونَ»
        .replace(new RegExp(`ء(?!${V})`, "g"), "ا") // «يَأۡمُرُ», «يَامُرُ»
        .replace(new RegExp(`[ءػ]${V}?`, "g"), "ء") // a hamza eased or changed, with its vowel
        .replace(/[وي](?=ء)/g, "") // the hamza's seat: «أَئِذَا», «أَىٜذَا»
        .replace(/ءا(?=ء)/g, "ء") // idkhal, an alef between two hamzas: «أَٰئِذَا»
        .replace(/ى/g, "ي")
        .replace(/\u064E(?=\u0651?[يا])/g, "") // the fatha an imala or taqlil puts a dot in place of
        .replace(new RegExp(`${V}$`), ""), // a word's last vowel: al-Susi's idgham, Warsh's naql
    )
    .join(" ");
}

/** A reading only in waqf («ووقف عليه بالهاء»): the printed texts, written for wasl, do not show it. */
export const WAQF_ONLY = /(?:^|\s)[وف]?(?:و?قف|يقف|وقفا|بالوقف|عند الوقف|في الوقف)(?![\u0621-\u064A])/;
const WASL = /وصلا|الوصل|الحالين|وقفا ووصلا|وصلا ووقفا/;
// What a reading reads in wasl: «أثبت الياء وقفا وحذفها وصلا» reads «حذفها», as «حذفها في الحالين» does.
const inWasl = (reading: string) =>
  (reading.match(/\sوقفا\s+و(.+?)\s+وصلا$/)?.[1] ?? reading).replace(/\s+(?:في الحالين|مطلقا|وصلا ووقفا|وقفا ووصلا)$/, "").replace(/^و/, "");

/**
 * A part of a reading that no printed text shows: Warsh's tarqiq and taghliz, a rawi «على أصله» (his
 * usul), a reading only in waqf. «بفتحها، غلظ لامه» is read as «بفتحها» is.
 */
const UNWRITTEN_PART = /^(?:(?:رقق|غلظ|فخم)(?:ها|هما|ه)?|على أصله|و?له في|وقف|يقف|في الوقف|عند الوقف|بالوقف|وقفا|كذلك (?:وقفا|عند الوقف|ابتداء))(?![\u0621-\u064A])/;
const asWritten = (reading: string) =>
  reading
    .split("، ")
    .filter((part, i) => i === 0 || !UNWRITTEN_PART.test(part))
    .join("، ")
    .replace(/\s+(?:و?رقق|و?غلظ)\s.*$/, ""); // «بكسر السين وحذف الألف ورقق راءه»

export function auditQiraat(db: DatabaseSync): { checked: number; mismatches: Mismatch[] } {
  const rawiOf = new Map((db.prepare("SELECT key, rawi FROM riwayat").all() as { key: string; rawi: string }[]).map((r) => [r.key, r.rawi]));
  const entries = db
    .prepare(
      `SELECT e.seq, e.repeat, a.surah, a.ayah, e.headword, e.readings, e.forms FROM qiraat_entries e JOIN ayahs a ON a.id = e.ayah_id
       WHERE e.kind = 'farsh' AND e.readings IS NOT NULL AND e.forms IS NOT NULL ORDER BY e.seq, e.repeat, a.id, e.word_from`,
    )
    .all() as { seq: number; repeat: number; surah: number; ayah: number; headword: string; readings: string; forms: string }[];
  // An item and the other places its words are on («إنه من. فإنه»: 6:54's two words), together.
  const items = new Map<number, typeof entries>();
  for (const e of entries) items.set(e.seq, [...(items.get(e.seq) ?? []), e]);
  const mismatches: Mismatch[] = [];
  let checked = 0;
  for (const places of items.values()) {
    const it = places.find((p) => !p.repeat) ?? places[0];
    const readings = JSON.parse(it.readings) as [string, string[], string][];
    const readingOf = (rawi: string) => readings.findIndex(([, rs]) => rs.includes(rawi));
    const hafs = readingOf("hafs");
    // The ruling does not say what Hafs reads, or gives him two ways (one of them printed): nothing to compare.
    if (hafs < 0 || readings[hafs][2]) continue;
    checked++;
    const forms = places.map((p) => JSON.parse(p.forms) as [string, string[]][]);
    const keys = [...new Set(forms.flatMap((f) => f.flatMap(([, ks]) => ks)))].filter((k) => k !== "hafs");
    for (const k of keys) {
      const rawi = rawiOf.get(k)!;
      const r = readingOf(rawi);
      // A reading «بخلف» has two ways, one of them perhaps Hafs's.
      if (r < 0 || readings[r][2]) continue;
      const asHafs = r === hafs || asWritten(readings[r][0]) === asWritten(readings[hafs][0]);
      const printedAsHafs = forms.every((f) => !f.some(([, ks]) => ks.includes(k)) || f[0][1].includes(k));
      if (printedAsHafs === asHafs) continue;
      const m: Mismatch = { at: `${it.surah}:${it.ayah}`, headword: it.headword, rawi, book: asHafs ? "as-hafs" : "differs" };
      const textOf = (f: [string, string[]][]) => f.find(([, ks]) => ks.includes(k))?.[0];
      if (asHafs && forms.every((f) => !textOf(f) || withoutUsul(textOf(f)!) === withoutUsul(f[0][0]))) m.why = "usul";
      if (!asHafs && WAQF_ONLY.test(readings[r][0]) && (!WASL.test(readings[r][0]) || inWasl(readings[r][0]) === inWasl(readings[hafs][0]))) m.why = "waqf";
      const byHand = EXPLAINED[`${m.at} ${m.headword}`];
      if (!m.why && byHand?.rawis.includes(rawi)) m.why = byHand.why;
      mismatches.push(m);
    }
  }
  return { checked, mismatches };
}

/** The entries of EXPLAINED (item and rawi) that no mismatch is explained by: stale, once fixed. */
export function staleExplanations(mismatches: Mismatch[]): string[] {
  const seen = new Set(mismatches.map((m) => `${m.at} ${m.headword} ${m.rawi}`));
  return Object.entries(EXPLAINED).flatMap(([item, { rawis }]) => rawis.filter((r) => !seen.has(`${item} ${r}`)).map((r) => `${item} ${r}`));
}

if (import.meta.main) {
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  const { checked, mismatches } = auditQiraat(db);
  const items = new Set(mismatches.map((m) => `${m.at} ${m.headword}`));
  console.log(`${checked} farsh items checked; ${items.size} items, ${mismatches.length} rawis disagree with the printed texts`);
  const why = (w?: string) => (w === "usul" || w === "waqf" ? w : w ? "by hand" : "open");
  const counts = Map.groupBy(mismatches, (m) => why(m.why));
  console.log([...counts].map(([w, ms]) => `${w}: ${ms.length}`).join(", "));
  const count = Number(process.argv[2] ?? 40);
  const byItem = new Map<string, Mismatch[]>();
  for (const m of mismatches.filter((m) => !m.why)) byItem.set(`${m.at} «${m.headword}»`, [...(byItem.get(`${m.at} «${m.headword}»`) ?? []), m]);
  for (const [k, ms] of [...byItem].slice(0, count)) console.log(`  ${k}: ${ms.map((m) => `${m.rawi} ${m.book === "as-hafs" ? "printed differently" : "printed as Hafs"}`).join(", ")}`);
}
