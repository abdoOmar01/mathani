// Ayahs a tafsir's Content Sync copy leaves without a passage, and what the build does about them.
//
// Ibn Kathir comments on a section of verses at once: the printed book quotes the section (e.g.
// 5:96–99) and then discusses it, not always verse by verse. Quran Foundation split the book into
// one row per verse and left the verses he did not single out with no row (the API answers 404 for
// 5:97). The text is not lost: those verses belong to a neighbouring passage. So each one joins
// the passage of another verse of its section, which is widened to cover it. Sections checked
// against the printed book: Ibn Kathir, ed. Sami Salamah (Dar Taybah), as Shamela publishes it
// (https://shamela.ws/book/8473/<page>, page in each comment).
//
// Gaps with no neighbour to join, because the passage itself is lost upstream, are listed in
// KNOWN_TAFSIR_GAPS instead: pipeline/checks.ts reports them as notes, and only new gaps as warnings.

/** A passage of a tafsir: surah, first and last ayah. */
export interface PassageRange {
  surah: number;
  from: number;
  to: number;
}

/**
 * Per tafsir slug: uncovered ayah → the ayah of its section whose passage covers it. The joined
 * ayah is the one before it in the section, or the one whose passage quotes it, or (at the head
 * of a section) the one after it. Every ayah between the two must be a gap joined the same way.
 */
export const TAFSIR_JOINS: Record<string, Record<string, string>> = {
  "ibn-kathir": {
    "5:97": "5:96", // section 96–99, p. 1462
    "6:56": "6:55", // 55–59, p. 1528
    "11:47": "11:46", // 46–47, p. 2124
    "20:68": "20:67", // 65–70, p. 2711
    "20:79": "20:78", // 77–79, p. 2716
    "23:37": "23:36", // 31–41, p. 2882
    "26:104": "26:103", // 90–104, p. 3054; the 103 passage quotes it
    "26:159": "26:158", // 153–159, p. 3061; the 158 passage quotes it
    "26:164": "26:163", // 160–164, p. 3062
    "26:174": "26:173", // 165–175, p. 3062
    "26:175": "26:173", // the 173 passage quotes it
    "26:178": "26:177", // 176–180, p. 3063
    "26:179": "26:177",
    "26:180": "26:177",
    "30:16": "30:17", // 16–19, p. 3212: the head of its section
    "33:47": "33:46", // 45–48, p. 3342
    "37:137": "37:138", // 133–138, p. 3536; the 138 passage quotes it
    "38:70": "38:69", // 65–70, p. 3578
    "42:31": "42:30", // 29–31, p. 3705
    "43:27": "43:26", // 26–33, p. 3723
    "47:28": "47:27", // 24–28, p. 3818; the 27 passage quotes it
    "53:15": "53:14", // 5–18, p. 3942; the 14 passage quotes it
    "54:35": "54:34", // 33–40, p. 3978
    "74:15": "74:14", // 11–17, p. 4311
    "74:32": "74:31", // 31–37, p. 4315
    "74:46": "74:45", // 38–47, p. 4319
    "75:28": "75:27", // 26–40, p. 4327
    "77:14": "77:13", // 1–15, p. 4342
    "77:18": "77:17", // 16–19, p. 4344
    "77:23": "77:22", // 20–28, p. 4344
    "86:16": "86:15", // 11–17, p. 4422
  },
};

/** Per tafsir slug: ayahs no passage covers, with the reason, until a source for them is found. */
export const KNOWN_TAFSIR_GAPS: Record<string, Record<string, string>> = {
  saadi: {
    // Printed page 443 (ed. al-Luwayhiq) lost its head in the digital text Quran Foundation and
    // Shamela share (https://shamela.ws/book/42/962 → 963): the commentary on 64 and the start of
    // that on 65. Upstream's 16:65 passage begins mid-sentence: «عن الله مواعظه…».
    "16:64": "Saadi's words on this ayah are lost upstream (printed page 443)",
  },
};

const parseKey = (k: string) => k.split(":").map(Number) as [number, number];

/**
 * Widens passages so each joined ayah is covered: the narrowest passage covering its target is
 * stretched to reach it. Joins whose ayah is already covered are skipped and returned as `unused`
 * (upstream filled the gap: the entry can go). Throws when a join is malformed: another surah, a
 * target with no passage, or covered ayahs between the gap and its target.
 */
export function joinGaps(passages: PassageRange[], joins: Record<string, string>): { unused: string[] } {
  const covers = (s: number, a: number) => passages.some((p) => p.surah === s && p.from <= a && a <= p.to);
  const uncovered = new Set(Object.keys(joins).filter((k) => !covers(...parseKey(k))));
  const unused = Object.keys(joins).filter((k) => !uncovered.has(k));
  // Each target's passage, chosen before any is widened.
  const passageOf = new Map<string, PassageRange | undefined>();
  for (const target of new Set(Object.values(joins))) {
    const [ts, ta] = parseKey(target);
    const narrowest = passages
      .filter((q) => q.surah === ts && q.from <= ta && ta <= q.to)
      .sort((x, y) => x.to - x.from - (y.to - y.from))[0];
    passageOf.set(target, narrowest);
  }
  for (const [gap, target] of Object.entries(joins)) {
    if (!uncovered.has(gap)) continue;
    const [s, a] = parseKey(gap);
    const [ts, ta] = parseKey(target);
    if (ts !== s) throw new Error(`tafsir join ${gap} → ${target}: another surah`);
    for (let x = Math.min(a, ta) + 1; x < Math.max(a, ta); x++) {
      if (!uncovered.has(`${s}:${x}`) || joins[`${s}:${x}`] !== target) {
        throw new Error(`tafsir join ${gap} → ${target}: ${s}:${x} lies between them and is not joined to ${target}`);
      }
    }
    const p = passageOf.get(target);
    if (!p) throw new Error(`tafsir join ${gap} → ${target}: no passage covers ${target}`);
    p.from = Math.min(p.from, a);
    p.to = Math.max(p.to, a);
  }
  return { unused };
}
