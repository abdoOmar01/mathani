// Builds pipeline/sources/nawasikh.json, the claimed abrogations of «نواسخ القرآن» (pipeline/naskh.ts),
// from the book's pages on Shamela. Run it only to refresh that file, which is committed: the site
// build reads the file and never contacts Shamela.
// Pages are cached in data/raw/shamela-38121/ (one request a second when missing).
// Usage: node pipeline/nawasikh.ts [--force]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { matchHeadword } from "./gharib.ts";
import { NAWASIKH_BOOK, NAWASIKH_FILE, NAWASIKH_PAGES, REF, parseNawasikh, refsIn, type NaskhEntry, type NawasikhFile, type Verdict } from "./naskh.ts";
import type { BookPage } from "./nuzul.ts";
import { locateQuote, quranWords, surahNames, type QuranWords } from "./quote.ts";
import { pageParts, printedPage, shamelaPage } from "./shamela.ts";

/**
 * Entries whose ayah the edition misnumbers or gives in a way the parser cannot read, by "surah:printed
 * page:start of the entry's first line" -> [first, last] ayah.
 */
const AYAH_FIXES: Record<string, [number, number]> = {
  // «[ص: ٧١]»: the quote is 38:88.
  "38:186:قوله تعالى: وَلَتَعْلَمُنَّ نَ": [88, 88],
  // «[الشورى: ١٠]»: the quote is 42:15.
  "42:189:قوله تعالى: لَنا أَعْمالُنا وَ": [15, 15],
  // «وهما تكرار الأولتين: وَتَوَلَّ عَنْهُمْ حَتَّى حِينٍ وَأَبْصِرْ فَسَوْفَ يُبْصِرُونَ».
  "37:185:وهما تكرار الأولتين: وَتَوَلَّ": [178, 179],
  // «[ذكر الآية الأولى والثانية]» and «[… الثالثة والرابعة]»: each entry is on two ayahs, the second
  // given in its own reference («وقوله: … [الممتحنة: ٩] الآية»).
  "60:205:قوله تعالى: لا يَنْهاكُمُ اللَ": [8, 9],
  "60:206:قوله تعالى: إِذا جاءَكُمُ الْم": [10, 11],
};

/**
 * Ibn al-Jawzi's verdict on every entry, read by hand in the book: his own words («قلت», «والصحيح»,
 * «وليس هذا بشيء», «ولا أرى لنسخها وجها», «وقد تكلمنا على نظائرها»), and where he only reports, what he
 * reports. Each entry is "surah:first ayah"; the second entry on the same ayah is "…#2". A pattern
 * over his sentences proved unreliable (it took views he reports for his own), so there is none.
 *  - affirms: he says, or argues, that it is abrogated; e.g. 2:217 «الشهر الحرام فمنسوخ الحكم» (in his
 *    entry on 5:2), 24:3 (he cites al-Shafi'i agreeing with Ibn al-Musayyib).
 *  - partial: 5:2 (the sacred month and the hadi of the polytheists, not the rest), 60:10 (the
 *    dowry rulings, after Ahmad; he rejects the claim on «ولا تمسكوا بعصم الكوافر»).
 *  - undecided: he gives the views and picks none, or says only «يمكن أن تكون محكمة» (73:10, 45:14)
 *    or «فعلى هذا لا نسخ» of one reading (88:22, 59:7).
 *  - reported: he relays the claim and adds nothing (4:43, 28:55 «قال الأكثرون: فنسخت», 53:29 «وقد
 *    زعموا أن هذه الآية منسوخة بآية السيف»).
 *  - rejects: the rest, each with his words against it.
 */
const VERDICTS_BY_HAND: Record<Verdict, string[]> = {
  affirms: [
    "2:184", "2:217", "2:240", "4:15", "4:33", "6:68", "24:3", "58:12", "73:2",
  ],
  partial: [
    "5:2", "60:10",
  ],
  undecided: [
    "2:180", "2:192", "2:219", "2:256", "3:20", "4:6", "5:13", "6:104", "6:112", "6:137", "6:141", "6:159",
    "8:61", "16:67", "16:126", "16:127", "22:68", "23:54", "29:46", "33:49", "33:52", "37:174", "45:14", "47:4",
    "51:54", "59:7", "73:10", "88:22",
  ],
  reported: [
    "4:43", "4:63", "4:81", "4:90", "4:91", "6:106", "8:72", "9:7", "15:85", "15:94", "20:130", "20:135",
    "28:55", "32:30", "33:48", "43:89", "50:45", "53:29",
  ],
  rejects: [
    "2:3", "2:62", "2:81", "2:83", "2:104", "2:109", "2:115", "2:139", "2:158", "2:159", "2:173", "2:178",
    "2:183", "2:190", "2:191", "2:194", "2:196", "2:196#2", "2:215", "2:216", "2:219#2", "2:221", "2:222", "2:228",
    "2:229", "2:229#2", "2:233", "2:282", "2:284", "2:286", "3:28", "3:86", "3:97", "3:102", "3:111", "3:145",
    "3:186", "4:7", "4:8", "4:9", "4:10", "4:17", "4:22", "4:23", "4:24", "4:29", "4:64", "4:71",
    "4:80", "4:84", "4:92", "4:93", "4:145", "5:5", "5:6", "5:33", "5:42", "5:99", "5:105", "5:106",
    "6:15", "6:66", "6:69", "6:70", "6:91", "6:107", "6:108", "6:121", "6:135", "6:145", "6:158", "7:180",
    "7:183", "7:199", "8:1", "8:15", "8:33", "8:65", "8:67", "9:2", "9:5", "9:34", "9:39", "9:41",
    "9:44", "9:80", "9:120", "10:15", "10:41", "10:46", "10:99", "10:108", "10:109", "11:12", "11:15", "11:121",
    "13:6", "13:40", "15:3", "15:88", "15:89", "16:82", "16:125", "17:24", "17:54", "17:34", "17:110", "18:29", "19:39",
    "19:59", "19:71", "19:75", "19:84", "22:78", "23:96", "24:4", "24:27", "24:31", "24:54", "24:58", "24:61",
    "25:43", "25:63", "25:68", "26:224", "27:92", "29:50", "30:60", "31:23", "34:25", "35:23", "37:175", "37:178",
    "38:70", "38:88", "39:3", "39:13", "39:15", "39:39", "39:41", "39:46", "40:77", "41:34", "42:5", "42:6",
    "42:15", "42:20", "42:23", "42:39", "42:40", "42:41", "42:48", "43:83", "44:59", "46:9", "46:35", "47:36",
    "51:19", "52:31", "52:45", "52:48", "53:39", "54:6", "60:8", "64:14", "68:44", "68:48", "70:5", "70:42",
    "73:11", "73:19", "74:11", "76:8", "76:24", "76:29", "86:17", "95:8", "109:6",
  ],
};
/**
 * The ayahs cited as abrogating an entry, where the parser's reading (the references a sentence of
 * naskh gives) is wrong, checked by hand: "surah:first ayah" -> the ayahs.
 */
const ABROGATING_BY_HAND: Record<string, string[]> = {
  // «ثم صرفه الله إلى البيت العتيق فقال: سيقول السفهاء… [البقرة: ١٤٢]»: the narration's story; the
  // ayah said to abrogate it is 2:150.
  "2:115": ["2:150"],
  // «واختلفوا في ناسخها على ثلاثة أقوال: الأول… [التوبة: ٥]… والثاني: وقاتلوهم حتى لا تكون فتنة
  // [البقرة: ١٩٣]» (the third is the ayah itself): isnads inside the first item hide the second.
  "2:191": ["9:5", "2:193"],
  // «فنسخت بهذه الآية … وساعدها قوله: انفروا خفافا وثقالا»: 4:77 is said to be abrogated by this
  // ayah, and 9:41 supports it; the ayahs said to abrogate it are the two of «في ناسخها على قولين».
  "2:216": ["2:286", "9:122"],
  // The edition prints «[البقرة: ٢٨٥]» for «يُرِيدُ اللَّهُ بِكُمُ الْيُسْرَ» (2:185).
  "2:286": ["2:185"],
  // …and «[آل عمران: ١٨]» for «مَنْ كانَ يُرِيدُ الْعاجِلَةَ عَجَّلْنا لَهُ فِيها» (17:18).
  "3:145": ["17:18"],
  // «ولهم في ناسخه ثلاثة أقوال: الأول: آية السيف… والثاني: قاتلوا الذين لا يؤمنون بالله [التوبة: ٢٩].
  // والثالث: وإما تخافن من قوم خيانة [الأنفال: ٥٨]»: an isnad inside the first item hides the others.
  "5:13": ["9:5", "9:29", "8:58"],
  // «وهؤلاء زعموا أنها ناسخة لقوله: ولا تأكلوا مما لم يذكر اسم الله عليه»: 5:5 is said to abrogate
  // 6:121, not to be abrogated by it.
  "5:5": [],
  // «في ناسخها ثلاثة أقوال: الأول… [النساء: ٩٣]… والثاني: قوله: إن الله لا يغفر أن يشرك به [النساء: ٤٨]»:
  // a remark of al-Nahhas between the two items hides the second (the third, «إلا من تاب», is 25:70).
  "25:68": ["4:93", "4:48"],
  // «وكذلك قوله في عبس… وكذلك في سورة التكوير…»: ayahs said to be abrogated with it, by 76:30.
  "76:29": ["76:30"],
};

/**
 * The cited abrogating ayahs whose reference does not fit the words it follows (a misprinted
 * number: «[البقرة: ٢٨٥]» after «يريد الله بكم اليسر»), as "ref: where the words are".
 */
function misprintedRefs(e: NaskhEntry, names: string[], quran: QuranWords): string[] {
  const out: string[] = [];
  const text = e[4].join(" ");
  for (const m of text.matchAll(REF)) {
    const [s, a, b] = refsIn(m[0], names)[0];
    if (!s || !e[3].includes(`${s}:${a}`)) continue;
    const before = text.slice(Math.max(0, m.index - 120), m.index).replace(/\s*(?:الآية|الآيات|الآيتين)\s*\.?\s*$/, "");
    const words = before.split(/\s+/).filter((w) => /[\u0621-\u064A]/.test(w)).slice(-4);
    if (words.length < 2) continue;
    const fits = (x: number, strict: boolean, n = words.length) => matchHeadword(words.slice(-n).join(" "), quran.of(s, x) ?? [], 0, strict) !== null;
    let ok = false;
    for (let x = a; x <= b && !ok; x++) ok = fits(x, false) || fits(x, false, 2);
    if (ok) continue;
    for (let ss = 1; ss <= 114; ss++)
      for (let x = 1; x <= quran.counts[ss - 1]; x++)
        if (matchHeadword(words.join(" "), quran.of(ss, x) ?? [], 0, true)) out.push(`${m[0]} = ${s}:${a} but «${words.join(" ")}» is ${ss}:${x}`);
  }
  return out;
}

const VERDICT_OF = new Map(Object.entries(VERDICTS_BY_HAND).flatMap(([v, keys]) => keys.map((k) => [k, v as Verdict])));

export async function nawasikhPages(force = false): Promise<BookPage[]> {
  const pages: BookPage[] = [];
  for (let id = 1; id <= NAWASIKH_PAGES; id++) {
    const html = await shamelaPage(NAWASIKH_BOOK, id, force);
    pages.push({ id, printed: printedPage(html, id), ...pageParts(html) });
  }
  return pages;
}

if (import.meta.main) {
  const force = process.argv.includes("--force");
  const names = surahNames();
  const words = quranWords();
  const { entries, problems } = parseNawasikh(await nawasikhPages(force), names, (q, s, around) =>
    locateQuote(q, s, words, undefined, around),
  );
  const seen = new Map<string, number>();
  const unread: string[] = [];
  for (const e of entries) {
    const fix = AYAH_FIXES[`${e[0]}:${e[7]}:${e[4][0].slice(0, 30)}`];
    if (fix) [e[1], e[2]] = fix;
    if (!e[1]) continue; // reported by the parser
    const key = `${e[0]}:${e[1]}`;
    if (e[2] > words.counts[e[0] - 1] || e[1] < 1) problems.push(`BAD AYAH ${key}-${e[2]}`);
    // The reference against the quote: an edition's misprinted number shows here.
    const quote = e[4][0].replace(/^(?:و?قوله(?: تعالى)?|قال تعالى)\s*:?\s*/, "");
    const at = fix ? null : locateQuote(quote, e[0], words, [e[1], e[2]]);
    if (!fix && at && (at < e[1] || at > e[2])) problems.push(`MISMATCH ${key}-${e[2]} but the quote is ${e[0]}:${at} «${quote.slice(0, 50)}» [${e[0]}:${e[7]}:${e[4][0].slice(0, 30)}]`);
    const byHand = ABROGATING_BY_HAND[key];
    if (byHand) e[3] = byHand;
    else for (const m of misprintedRefs(e, names, words)) problems.push(`MISPRINTED ABROGATING REF? ${key}: ${m}: fix it in ABROGATING_BY_HAND`);
    for (const r of e[3]) {
      const [s, a] = r.split(":").map(Number);
      if (!words.of(s, a)) problems.push(`BAD ABROGATING AYAH ${r} for ${key}`);
    }
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    const verdict = VERDICT_OF.get(n > 1 ? `${key}#${n}` : key);
    if (verdict) e[8] = verdict;
    else unread.push(n > 1 ? `${key}#${n}` : key);
  }
  for (const k of Object.keys(ABROGATING_BY_HAND)) if (!seen.has(k)) problems.push(`ABROGATING FIX FOR NO ENTRY ${k}`);
  // No entry ships with a verdict nobody read.
  if (unread.length) {
    console.error(`No verdict for ${unread.join(", ")}: read each in the book and add it to VERDICTS_BY_HAND. Nothing written.`);
    process.exit(1);
  }
  const keys = new Set([...seen].flatMap(([k, n]) => Array.from({ length: n }, (_, i) => (i ? `${k}#${i + 1}` : k))));
  for (const k of VERDICT_OF.keys()) if (!keys.has(k)) problems.push(`VERDICT FOR NO ENTRY ${k}`);

  const kept = entries.filter((e) => e[1] > 0);
  const out: NawasikhFile = {
    source: {
      title: "نواسخ القرآن (ناسخ القرآن ومنسوخه)",
      author: "ابن الجوزي",
      edition: "تحقيق أبي عبد الله الداني بن منير آل زهوي، شركة أبناء شريف الأنصاري، بيروت، الطبعة الأولى ١٤٢٢هـ - ٢٠٠١م",
      url: `https://shamela.ws/book/${NAWASIKH_BOOK}`,
      fetchedAt: new Date().toISOString().slice(0, 10),
    },
    entries: kept,
  };
  const json = `{\n"source": ${JSON.stringify(out.source)},\n"entries": [\n${kept.map((e) => JSON.stringify(e)).join(",\n")}\n]\n}\n`;
  mkdirSync(join(NAWASIKH_FILE, ".."), { recursive: true });
  writeFileSync(NAWASIKH_FILE, json);

  const surahs = new Set(kept.map((e) => e[0]));
  const tally = Object.groupBy(kept, (e) => e[8]);
  console.log(
    `nawasikh: ${kept.length} entries in ${surahs.size} surahs; verdicts: ${Object.entries(tally).map(([k, v]) => `${k} ${v!.length}`).join(", ")}`,
  );
  for (const p of problems) console.log(`  ${p}`);
}
