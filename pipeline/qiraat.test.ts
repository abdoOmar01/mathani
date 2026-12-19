import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  applyCorrections, classify, leadingQuotes, namesIn, parseBadur, parseRuling, placeItems, RAWIS, rasm, readersIn, splitHeadwords,
  type Page,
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

describe("parseRuling", () => {
  const short = (text: string) => parseRuling(text)?.map((r) => `${r.reading}|${r.rawis.join("+")}|${r.note}`);

  test("splits «قرأ X بكذا والباقون بكذا», the rest being every rawi not named", () => {
    const r = parseRuling("قرأ عاصم والكسائي ويعقوب وخلف في اختياره بإثبات ألف بعد الميم لفظا والباقون بحذفها.")!;
    assert.equal(r.length, 2);
    assert.equal(r[0].reading, "بإثبات ألف بعد الميم لفظا");
    assert.deepEqual(r[0].rawis, ["shuba", "hafs", "abul-harith", "duri-kisai", "ruways", "rawh", "ishaq", "idris"]);
    assert.equal(r[1].reading, "بحذفها");
    assert.equal(r[0].rawis.length + r[1].rawis.length, RAWIS.length);
    assert.ok(!r[1].rawis.some((k) => r[0].rawis.includes(k)));
  });

  test("reads the verb before the names, and «غيرهم»", () => {
    assert.deepEqual(short("فتح الباء فيهما المدنيان والمكي والبصري وأسكنها غيرهم."), [
      "فتح الباء فيهما|qalun+warsh+bazzi+qunbul+duri-abu-amr+susi+ibn-wardan+ibn-jammaz|",
      "أسكنها|hisham+ibn-dhakwan+shuba+hafs+khalaf-hamza+khallad+abul-harith+duri-kisai+ruways+rawh+ishaq+idris|",
    ]);
  });

  test("gives «الباقون» every rawi not named before it, and drops what follows when it repeats one", () => {
    // Ya'qub reads «وَهُوَ» as «الباقون» do; his stop «وَهُوَهْ» is another matter.
    assert.deepEqual(short("معا أسكن الهاء قالون والبصري وعلي وأبو جعفر، وضمها الباقون ووقف عليه يعقوب بالهاء، وقد تقدم غير مرة."), [
      "معا أسكن الهاء|qalun+duri-abu-amr+susi+abul-harith+duri-kisai+ibn-wardan+ibn-jammaz|",
      "ضمها|warsh+bazzi+qunbul+hisham+ibn-dhakwan+shuba+hafs+khalaf-hamza+khallad+ruways+rawh+ishaq+idris|",
    ]);
    assert.deepEqual(short("قرأ شعبة وحمزة بفتح الهمزة وألف بعدها وكسر الذال والباقون بإسكان الهمزة وفتح الذال، وأبدل ورش والسوسي وأبو جعفر الهمزة في الحالين، ولحمزة فيها وقفا التحقيق والتسهيل."), [
      "بفتح الهمزة وألف بعدها وكسر الذال|shuba+khalaf-hamza+khallad|",
      "بإسكان الهمزة وفتح الذال|qalun+warsh+bazzi+qunbul+duri-abu-amr+susi+hisham+ibn-dhakwan+hafs+abul-harith+duri-kisai+ibn-wardan+ibn-jammaz+ruways+rawh+ishaq+idris|",
    ]);
  });

  test("goes on after a line break, and keeps «وصلا»", () => {
    assert.deepEqual(short("قرأ ابن وردان بخلف عنه سقاة بضم السين.\nوقرأ الباقون سقاية بكسر السين.\nوهو الوجه الثاني لابن وردان."), [
      "سقاة بضم السين|ibn-wardan|بخلف عنه",
      "سقاية بكسر السين|qalun+warsh+bazzi+qunbul+duri-abu-amr+susi+hisham+ibn-dhakwan+shuba+hafs+khalaf-hamza+khallad+abul-harith+duri-kisai+ibn-jammaz+ruways+rawh+ishaq+idris|",
    ]);
    assert.equal(parseRuling("قرأ البصري وصلا بكسر الهاء والميم، والباقون بكسر الهاء وضم الميم وصلا.")![0].reading, "وصلا بكسر الهاء والميم");
  });

  test("puts «بخلف» on the rawi it is about", () => {
    assert.deepEqual(short("قرأ البصري بخلف عن الدوري بإسكان الراء، والوجه الثاني للدوري اختلاس ضمة الراء، والباقون بالضمة الكاملة."), [
      "بإسكان الراء|duri-abu-amr+susi|بخلف عن الدوري",
      "بالضمة الكاملة|qalun+warsh+bazzi+qunbul+hisham+ibn-dhakwan+shuba+hafs+khalaf-hamza+khallad+abul-harith+duri-kisai+ibn-wardan+ibn-jammaz+ruways+rawh+ishaq+idris|",
    ]);
    assert.equal(parseRuling("قرأ المدنيان وابن ذكوان وهشام بخلف عنه بتخفيف النون، والباقون بتشديدها.")![0].note, "بخلف عن هشام");
  });

  test("notes «بخلف عنه», and leaves out the book's asides", () => {
    assert.deepEqual(
      short("قرأ أبو جعفر بخلف عنه بإبدال الهمزة ياء خالصة وصلا ووقفا، وبهذا الوجه وقف حمزة، والباقون بالهمزة المحققة، وهو الوجه الثاني لأبي جعفر."),
      [
        "بإبدال الهمزة ياء خالصة وصلا ووقفا|ibn-wardan+ibn-jammaz|بخلف عنه",
        "بالهمزة المحققة|qalun+warsh+bazzi+qunbul+duri-abu-amr+susi+hisham+ibn-dhakwan+shuba+hafs+khalaf-hamza+khallad+abul-harith+duri-kisai+ruways+rawh+ishaq+idris|",
      ],
    );
  });

  test("reads «غيرهما» as the rest", () => {
    assert.equal(parseRuling("فتح الياء ابن كثير وشعبة وكسرها غيرهما.")!.length, 2);
  });

  test("gives null for a ruling with no names, two «الباقون», an exception, or a «الباقون» it did not reach", () => {
    assert.equal(parseRuling("قرأ نافع بحذف التنوين، والباقون بتنوينه إلا هشاما فقرأ كقراءة نافع."), null);
    assert.equal(parseRuling("قرأ البزي بخلف عنه بتقديم الهمزة. وتأخير الياء فيصير النطق بألف وقرأ الباقون بياء ساكنة."), null);
    assert.equal(parseRuling("فيه همزتان متفقتان من كلمتين، وقد اختلف فيهما مذاهب القراء، وإليك بيانها مفصلة."), null);
    assert.equal(parseRuling("قرأ حمزة بكسر اللام والباقون بفتحها، وقرأ المدنيان آتيناكم بالنون والألف. والباقون بتاء مضمومة."), null);
  });
});
