import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { ayahIndex, findJumps, fold, normalizeQuery, searchAyahs, surahMatcher, type SearchIndex } from "./search.ts";

// A tiny index: three surahs of 3, 2 and 2 ayahs (simple text, as in /search-index.json).
const index: SearchIndex = {
  names: ["الفاتحة", "البقرة", "الكهف"],
  counts: [3, 2, 2],
  starts: [1, 2, 293],
  texts: [
    "بسم الله الرحمن الرحيم",
    "الحمد لله رب العالمين",
    "الرحمن الرحيم",
    "الله لا إله إلا هو الحي القيوم",
    "يا أيها الذين آمنوا اتقوا الله",
    "الحمد لله الذي أنزل على عبده الكتاب",
    "قيما لينذر بأسا شديدا من لدنه",
  ],
};
const folded = index.texts.map(fold);
const keys = (q: string) => searchAyahs(index, q, folded).map((h) => `${h.surah}:${h.ayah}`);

describe("normalizeQuery", () => {
  test("drops diacritics and tatweel, folds letter variants and digits", () => {
    assert.equal(normalizeQuery("ٱلرَّحْمَـٰنِ"), "الرحمن");
    assert.equal(normalizeQuery("إِلَٰهَ"), "اله");
    assert.equal(normalizeQuery("مُوسَىٰ رَحْمَةً"), "موسي رحمه");
    assert.equal(normalizeQuery("٢:٢٥٥"), "2:255");
  });
  test("accepts every spelling of the vocative يا أيها", () => {
    for (const q of ["يأيها", "ياأيها", "يا أيها", "يا ايها"]) assert.equal(normalizeQuery(q), "يا ايها");
  });
});

describe("surahMatcher", () => {
  test("numbers match by prefix, names ignore variants, «سورة» and «ال», Latin the transliteration", () => {
    const m = (q: string, id: number, name: string, translit?: string) => surahMatcher(q)(id, name, translit);
    assert.ok(m("", 2, "البقرة"));
    assert.ok(m("١١", 112, "الإخلاص"));
    assert.ok(!m("11", 2, "البقرة"));
    assert.ok(m("سورة البقره", 2, "البقرة"));
    assert.ok(m("اخلاص", 112, "الإخلاص"));
    assert.ok(m("baq", 2, "البقرة", "Al-Baqarah"));
    assert.ok(!m("baq", 3, "آل عمران", "Aal-i-Imraan"));
  });
});

describe("findJumps", () => {
  test("surah:ayah references, checked against the ayah counts", () => {
    assert.deepEqual(findJumps(index, "2:2"), [{ kind: "ayah", surah: 2, ayah: 2 }]);
    assert.deepEqual(findJumps(index, "٢ ١"), [{ kind: "ayah", surah: 2, ayah: 1 }]);
    assert.deepEqual(findJumps(index, "2:9"), []);
  });
  test("surah names, with or without the article, «سورة» or an ayah number", () => {
    assert.deepEqual(findJumps(index, "الكهف"), [{ kind: "surah", surah: 3 }]);
    assert.deepEqual(findJumps(index, "سورة كهف"), [{ kind: "surah", surah: 3 }]);
    assert.deepEqual(findJumps(index, "البقرة ٢"), [{ kind: "ayah", surah: 2, ayah: 2 }]);
    assert.deepEqual(findJumps(index, "البقره 5"), []);
  });
  test("pages and bare surah numbers", () => {
    assert.deepEqual(findJumps(index, "صفحة ٥٠"), [{ kind: "page", page: 50 }]);
    assert.deepEqual(findJumps(index, "صفحه 605"), []);
    assert.deepEqual(findJumps(index, "3"), [{ kind: "surah", surah: 3 }]);
  });
});

describe("searchAyahs", () => {
  test("finds every ayah with all the words, in mushaf order, ignoring diacritics", () => {
    assert.deepEqual(keys("الرَّحِيمِ"), ["1:1", "1:3"]);
    assert.deepEqual(keys("الحمد لله"), ["1:2", "3:1"]);
  });
  test("ranks exact phrases first", () => {
    assert.deepEqual(keys("لله الحمد"), ["1:2", "3:1"]); // no phrase match: mushaf order
    assert.deepEqual(keys("الرحمن الرحيم"), ["1:1", "1:3"]);
    assert.deepEqual(keys("الحي القيوم الله"), ["2:1"]);
  });
  test("1–2 letter words match whole words only", () => {
    assert.deepEqual(keys("لا هو"), ["2:1"]);
    assert.deepEqual(keys("من"), ["3:2"]); // not «الرحمن», «آمنوا»
  });
  test("returns highlight ranges in the original text", () => {
    const [hit] = searchAyahs(index, "القيوم", folded);
    const [a, b] = hit.ranges[0];
    assert.equal(hit.text.slice(a, b), "القيوم");
  });
  test("ignores queries with nothing to search", () => {
    assert.deepEqual(keys("ا"), []);
    assert.deepEqual(keys("2:255"), []);
  });
});

describe("ayahIndex", () => {
  test("is the ayah's position in the per-ayah arrays", () => {
    assert.equal(ayahIndex(index, 1, 1), 0);
    assert.equal(ayahIndex(index, 2, 2), 4);
    assert.equal(ayahIndex(index, 3, 1), 5);
    assert.equal(searchAyahs(index, "لدنه", folded)[0].at, 6);
  });
});
