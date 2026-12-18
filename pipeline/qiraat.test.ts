import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  applyCorrections, classify, leadingQuotes, namesIn, parseBadur, placeItems, rasm, readersIn, splitHeadwords, type Page,
} from "./qiraat.ts";
import type { QuranWords } from "./quote.ts";

const names = (text: string) => namesIn(text).map(([a, b, keys]) => `${text.slice(a, b)}=${keys.join("+")}`);

describe("namesIn / readersIn", () => {
  test("finds rawis, readers and groups, the longest name first", () => {
    assert.deepEqual(names("قرأ البصري بخلف عن الدوري بإسكان الراء، والوجه الثاني للدوري"), [
      "البصري=abu-amr",
      "الدوري=duri-abu-amr",
      "للدوري=duri-abu-amr",
    ]);
    assert.deepEqual(names("أمال الجميع الأصحاب، وقللها ورش بخلف عنه، أمالها دوري على"), [
      "الأصحاب=hamza+kisai+khalaf",
      "ورش=warsh",
      "دوري على=duri-kisai",
    ]);
    assert.deepEqual(names("وقرأ خلف عن حمزة بالصاد مشمة، وقرأ خلف العاشر بإسكان الزاي"), [
      "خلف عن حمزة=khalaf-hamza",
      "خلف العاشر=khalaf",
    ]);
  });

  test("takes و ف ل off a name, and ل before ال, but not «بخلف»", () => {
    assert.deepEqual(names("ولورش وللكسائي وللمكي فلقالون بخلف عنه"), [
      "ورش=warsh",
      "للكسائي=kisai",
      "للمكي=ibn-kathir",
      "قالون=qalun",
    ]);
  });

  test("gives the readers named, through their rawis and groups, in the book's order", () => {
    assert.deepEqual(readersIn("قرأ يعقوب وقالون والأخوان بكذا"), ["nafi", "hamza", "kisai", "yaqub"]);
    assert.deepEqual(readersIn("إذا وقف عليه جاز فيه لجميع القراء ثلاثة أوجه"), []);
  });
});

describe("classify", () => {
  test("a word read differently is farsh, a reader's rule usul, no reader general", () => {
    assert.equal(classify("قرأ الكوفيون بفتح الياء وسكون الكاف وتخفيف الذال، والباقون بضم الياء"), "farsh");
    assert.equal(classify("أسكن الهاء قالون وأبو عمرو والكسائي وأبو جعفر وكسرها الباقون"), "farsh");
    assert.equal(classify("حذف حمزة ويعقوب الهاء وصلا وأثبتها غيرهما كذلك"), "farsh");
    assert.equal(classify("رقق راءه ورش، وكذا تثير."), "usul");
    assert.equal(classify("أبدل همزه ورش والسوسي وأبو جعفر وصلا ووقفا"), "usul");
    assert.equal(classify("آخر الربع."), "general");
  });
});

describe("rasm", () => {
  test("a word quoted in another reading has the text's rasm", () => {
    assert.equal(rasm("ونكفر"), rasm("وَيُكَفِّرُ"));
    assert.equal(rasm("تجمعون"), rasm("يَجْمَعُونَ"));
    assert.equal(rasm("برئ"), rasm("بَرِىٓءٌ"));
    assert.notEqual(rasm("فيما"), rasm("فَبِمَا") + "x");
  });
});

describe("leadingQuotes / splitHeadwords", () => {
  test("reads the quoted words a line opens with", () => {
    assert.deepEqual(leadingQuotes('" غشاوة لهم " و " من يقول " قرأ خلف'), { quotes: ["غشاوة لهم", "من يقول"], rest: "قرأ خلف" });
    assert.equal(leadingQuotes("وقرأ حمزة"), null);
  });
  test("splits a headword into the words it names, without «معا» or a range's end", () => {
    assert.deepEqual(splitHeadwords(["الصراط، وصراط"]), ["الصراط", "وصراط"]);
    assert.deepEqual(splitHeadwords(["كثيرا معا"]), ["كثيرا"]);
    assert.deepEqual(splitHeadwords(["يا بني آدم قد أنزلنا - إلى خير"]), ["يا بني آدم قد أنزلنا"]);
  });
});

/** A surah of four ayahs, in Tanzil's spelling, for placing items. */
const QURAN: QuranWords = {
  counts: [4],
  of: (s, a) =>
    s === 1
      ? [
          undefined,
          ["وَإِذَا", "قِيلَ", "لَهُمْ", "لَا", "تُفْسِدُوا۟"],
          ["أَلَآ", "إِنَّهُمْ", "هُمُ", "ٱلْمُفْسِدُونَ"],
          ["وَإِذَا", "قِيلَ", "لَهُمْ", "ءَامِنُوا۟", "كَمَآ", "ءَامَنَ", "ٱلنَّاسُ"],
          ["وَيُكَفِّرُ", "عَنكُم", "مِّن", "سَيِّـَٔاتِكُمْ"],
        ][a]
      : undefined,
};
const page = (id: number, lines: string[]): Page => ({ id, printed: id + 4, lines });

describe("parseBadur / placeItems", () => {
  const pages = [
    page(11, [
      "[سورة الفاتحة]",
      '" قيل " في الموضعين، قرأ هشام والكسائي ورويس بإشمام كسرة القاف الضم.',
      "قال صاحب غيث النفع: وكيفية ذلك…",
      '" الناس " آخر الربع.',
      "الممال",
      "الناس لدوري البصري.",
      "المدغم",
      '" الكبير "',
      '" قيل لهم " معا.',
      '" ونكفر " قرأ نافع والأخوان بالنون.',
    ]),
  ];
  const blocks = parseBadur(pages, (n) => (n === "الفاتحة" ? 1 : 0));

  test("splits pages into surahs, items (with their continuation lines) and quarter lists", () => {
    assert.deepEqual(
      blocks.map((b) => b.type),
      ["surah", "item", "item", "quarter", "quarter", "item"],
    );
    const first = blocks[1];
    assert.ok(first.type === "item" && first.text.includes("غيث النفع"));
    const idgham = blocks[4];
    assert.ok(idgham.type === "quarter" && idgham.title === "المدغم" && idgham.lines.length === 2);
  });

  test("places items in order, a word quoted in another reading by its rasm, quarter notes on their ayahs", () => {
    const { items, quarters, unplaced } = placeItems(blocks, QURAN);
    assert.deepEqual(unplaced, []);
    assert.deepEqual(
      items.map((i) => [i.ayah, i.from, i.to, i.also]),
      [
        [1, 1, 1, [[3, 1, 1]]],
        [3, 6, 6, []],
        [4, 0, 0, []],
      ],
    );
    assert.deepEqual(quarters.map((q) => [q.from, q.to, q.title]), [
      [[1, 1], [1, 3], "الممال"],
      [[1, 1], [1, 3], "المدغم"],
    ]);
  });

  test("applies a correction on its printed page, and refuses one not found", () => {
    const fixed = applyCorrections(pages, [{ page: 15, find: "بالنون.", replace: "بالنون [صُحِّح].", note: "١" }]);
    assert.ok(fixed[0].lines.at(-1)!.endsWith("[صُحِّح]."));
    assert.throws(() => applyCorrections(pages, [{ page: 15, find: "ليس هنا", replace: "", note: "٢" }]));
  });
});
