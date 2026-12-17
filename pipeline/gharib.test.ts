import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { matchHeadword, parseAsserajPage, placeEntry } from "./gharib.ts";

// A Shamela page as served (shortened): paragraphs with a copy button each, then the next-page loader.
const P = (n: number, inner: string) =>
  `<p><span class="anchor" id="p${n}"></span>${inner}<a href="#p${n}" class="btn_tag btn btn-sm" aria-label="نسخ الفقرة ورابطها"><span class="text-gray fa fa-copy" aria-hidden="true"></span></a></p>`;
const page = (...ps: string[]) =>
  `<html><body><div class="nass" data-page-id="4" data-page-num="7">${ps.map((p, i) => P(i + 1, p)).join("")} </div> <div id="appended_pages"></div><p>(٩) ... {ليس} ... من الكتاب</p></body></html>`;
const E = (ayah: string, word: string, meaning: string) =>
  `<span class="c2">(${ayah})</span> ... <span class="c3">{${word}}</span> ... ${meaning}`;

describe("parseAsserajPage", () => {
  test("reads the surah header and the entries, skipping the column titles and the isti'adha", () => {
    const r = parseAsserajPage(
      page(
        "ترتيبها ١ ... سُورَةُ الفَاتِحَةِ ... آياتها ٧ ... مكية",
        "الآية ... الكلمة ... معناها",
        `* ... <span class="c3">{أَعُوذُ}</span> ... أَلْتَجِئُ وَأَعْتَصِمُ.`,
        E("١", "بِسْمِ اللهِ", `<span class="c5"> أَيْ:</span> أَبْتَدِئُ قِرَاءَتِي مُسْتَعِينًا بِاسْمِ اللهِ.`),
        E("٢", "رَبِّ", "المُرَبِّي لِخَلْقِهِ بِنِعَمِهِ."),
      ),
      0,
    );
    assert.equal(r.surah, 1);
    assert.deepEqual(r.entries, [
      [1, 1, "بِسْمِ اللهِ", "أَيْ: أَبْتَدِئُ قِرَاءَتِي مُسْتَعِينًا بِاسْمِ اللهِ."],
      [1, 2, "رَبِّ", "المُرَبِّي لِخَلْقِهِ بِنِعَمِهِ."],
    ]);
    assert.equal(r.unnumbered.length, 1);
    assert.deepEqual(r.rejected, []);
  });

  test("continues the surah of the previous page, reads multi-digit ayahs, ignores footnotes", () => {
    const r = parseAsserajPage(
      page(E("٢٣٥", "عُقْدَةَ النِّكَاحِ", "عَقْدَهُ."), "(١) انظر: تفسير الطبري (٢/ ٥١٣)."),
      2,
    );
    assert.equal(r.surah, 2);
    assert.deepEqual(r.entries, [[2, 235, "عُقْدَةَ النِّكَاحِ", "عَقْدَهُ."]]);
    assert.deepEqual(r.rejected, []);
  });

  test("a page can open a new surah", () => {
    const r = parseAsserajPage(page(E("٥", "جِيدِهَا", "عُنُقِهَا."), "ترتيبها ١١٢ ... سُورَةُ الإِخْلَاصِ ... آياتها ٤", E("٢", "الصَّمَدُ", "السَّيِّدُ.")), 111);
    assert.deepEqual(r.entries.map((e) => [e[0], e[1]]), [[111, 5], [112, 2]]);
  });

  test("reports an entry it cannot use instead of guessing", () => {
    const r = parseAsserajPage(page(E("٣", "", "بلا كلمة")), 2);
    assert.equal(r.entries.length, 0);
    assert.equal(r.rejected.length, 1);
  });
});

const words = (t: string) => t.split(" ");

describe("matchHeadword", () => {
  test("finds a word despite the different spelling of the Uthmani text", () => {
    // 1:1, 1:3
    assert.deepEqual(matchHeadword("بِسْمِ اللهِ", words("بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ")), [0, 1]);
    assert.deepEqual(matchHeadword("الرَّحْمنِ", words("ٱلرَّحْمَٰنِ ٱلرَّحِيمِ")), [0, 0]);
    // 2:3 «ٱلصَّلَوٰةَ»
    assert.deepEqual(matchHeadword("الصَّلَاةَ", words("ٱلَّذِينَ يُؤْمِنُونَ بِٱلْغَيْبِ وَيُقِيمُونَ ٱلصَّلَوٰةَ")), [4, 4]);
  });

  test("matches phrases over several words, and words the ayah writes as one", () => {
    // 1:6
    assert.deepEqual(matchHeadword("الصِّرَاطَ المُستَقِيمَ", words("ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ")), [1, 2]);
    // 2:21 «يَٰٓأَيُّهَا»
    assert.deepEqual(matchHeadword("يَا أَيُّهَا", words("يَٰٓأَيُّهَا ٱلنَّاسُ ٱعْبُدُوا۟ رَبَّكُمُ")), [0, 0]);
    // 111:5
    assert.deepEqual(matchHeadword("مِّن مَّسَدٍ", words("فِى جِيدِهَا حَبْلٌ مِّن مَّسَدٍۭ")), [3, 4]);
  });

  test("finds a headword quoted without its conjunction", () => {
    assert.deepEqual(matchHeadword("يَسْفِكُ", words("مَن يُفْسِدُ فِيهَا وَيَسْفِكُ ٱلدِّمَآءَ")), [3, 3]);
  });

  test("starts after the previous headword, for a word repeated in the ayah", () => {
    const ayah = words("مَن يُفْسِدُ فِيهَا وَيَسْفِكُ فِيهَا");
    assert.deepEqual(matchHeadword("فِيهَا", ayah), [2, 2]);
    assert.deepEqual(matchHeadword("فِيهَا", ayah, 3), [4, 4]);
  });

  test("returns null for a word that is not in the ayah", () => {
    assert.equal(matchHeadword("السَّمَاءِ", words("ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ")), null);
  });
});

describe("placeEntry", () => {
  // 18:108–109
  const ayahs: Record<number, string[]> = {
    108: words("خَـٰلِدِينَ فِيهَا لَا يَبْغُونَ عَنْهَا حِوَلًا"),
    109: words("قُل لَّوْ كَانَ ٱلْبَحْرُ مِدَادًا لِّكَلِمَـٰتِ رَبِّى لَنَفِدَ ٱلْبَحْرُ"),
  };
  const place = (ayah: number, head: string) => placeEntry(ayah, head, (a) => ayahs[a], () => 0);
  test("keeps an entry in its ayah when the word is there", () => {
    assert.deepEqual(place(108, "حِوَلًا"), { ayah: 108, at: [5, 5] });
  });
  test("moves a word the book numbered one ayah off", () => {
    assert.deepEqual(place(108, "لَنَفِدَ"), { ayah: 109, at: [7, 7] });
  });
  test("leaves a word found nowhere near in its ayah, unlocated", () => {
    assert.deepEqual(place(108, "السَّمَاءِ"), { ayah: 108, at: null });
  });
});

describe("matchHeadword, spellings found in the audit of the whole book", () => {
  test("an inner ىٰ is the alef the book writes", () => {
    // 45:34: not «يَوْمِكُمْ», which only the loosest spelling matched
    assert.deepEqual(matchHeadword("وَمَاوَاكُمْ", words("نَنسَىٰكُمْ كَمَا نَسِيتُمْ لِقَآءَ يَوْمِكُمْ هَـٰذَا وَمَأْوَىٰكُمُ ٱلنَّارُ")), [6, 6]);
  });
  test("a word quoted without its prefix does not take in the word before or after", () => {
    assert.deepEqual(matchHeadword("ضُحَاهَا", words("لَمْ يَلْبَثُوٓا۟ إِلَّا عَشِيَّةً أَوْ ضُحَىٰهَا")), [5, 5]); // 79:46
    assert.deepEqual(matchHeadword("وَعَتَوْا", words("لَقَدِ ٱسْتَكْبَرُوا۟ فِىٓ أَنفُسِهِمْ وَعَتَوْ عُتُوًّا كَبِيرًا")), [4, 4]); // 25:21
  });
  test("a small sin over sad, and a small high ya", () => {
    assert.deepEqual(matchHeadword("بَسْطَةً", words("وَزَادَكُمْ فِى ٱلْخَلْقِ بَصْۜطَةً")), [3, 3]); // 7:69
    assert.deepEqual(matchHeadword("وَلِيِّيَ", words("إِنَّ وَلِـِّۧىَ ٱللَّهُ")), [1, 1]); // 7:196
  });
});
