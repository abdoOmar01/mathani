import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { ayahNumbers, hasNoteMarker, parseSahihMusnad, surahByName, type BookPage } from "./nuzul.ts";
import { pageParts, printedPage } from "./shamela.ts";

/** Tanzil's names for the surahs these tests use; the others are left empty. */
const NAMES = Array.from({ length: 114 }, () => "");
Object.assign(NAMES, { 1: "البقرة", 2: "آل عمران", 3: "النساء", 8: "التوبة", 22: "المؤمنون", 47: "الفتح", 75: "الإنسان" });

const page = (id: number, printed: number, lines: string[], notes: string[] = []): BookPage => ({ id, printed, lines, notes });

describe("pageParts", () => {
  test("splits the footnotes (after the rule) from the text and reads the printed page", () => {
    const html =
      `<html><body><div class="nass" data-page-id="14" data-page-num="19">` +
      `<p>قوله تعالى:<a href="#p1" class="btn_tag"><span>نسخ</span></a></p><p>{فَاعْفُوا وَاصْفَحُوا} الآية ١٠٩.</p>` +
      `<p>عن بشر بن سعيد١ عن أبيه &amp; غيره</p><hr><p class="hamesh">١ كذا في الأصل.<br>٢ وانظر ما بعده.</p>` +
      ` </div> <div id="appended_pages"></div></body></html>`;
    assert.deepEqual(pageParts(html), {
      lines: ["قوله تعالى:", "{فَاعْفُوا وَاصْفَحُوا} الآية ١٠٩.", "عن بشر بن سعيد١ عن أبيه & غيره"],
      notes: ["١ كذا في الأصل.", "٢ وانظر ما بعده."],
    });
    assert.equal(printedPage(html, 14), 19);
    assert.deepEqual(pageParts(`<div class="nass"><p>سطر</p></div>`), { lines: ["سطر"], notes: [] });
  });
});

describe("surahByName", () => {
  test("reads headings, other names, parentheses and a misspelling one letter off", () => {
    assert.equal(surahByName("سورة البقرة", NAMES), 2);
    assert.equal(surahByName("آل عمرن", NAMES), 3);
    assert.equal(surahByName("قد أفلح", NAMES), 23);
    assert.equal(surahByName("(هل أتى)", NAMES), 76);
    assert.equal(surahByName("حم عسق", NAMES), 42);
    assert.equal(surahByName("ن", NAMES), 68);
    assert.equal(surahByName("سورة لا تعرف", NAMES), 0);
  });
});

describe("ayahNumbers", () => {
  test("gives the first and last ayah of a number phrase", () => {
    assert.deepEqual(ayahNumbers("الآية ٧٩"), [79, 79]);
    assert.deepEqual(ayahNumbers("الآيتان ٢٨٥، ٢٨٦"), [285, 286]);
    assert.deepEqual(ayahNumbers("الآيات ٨٦، ٨٧ إلى ٨٩"), [86, 89]);
    assert.equal(ayahNumbers("الآية"), null);
  });
});

describe("hasNoteMarker", () => {
  test("finds «(١)» and a digit after a word, not the numbers of a reference", () => {
    assert.ok(hasNoteMarker("قال أحمد (١) في المسند", "١"));
    assert.ok(hasNoteMarker("عن بشر بن سعيد١ عن أبيه", "١"));
    assert.ok(!hasNoteMarker("في صحيحه ج١ ص٢٧٤", "١"));
    assert.ok(!hasNoteMarker("رقم ١٩٢٥", "١"));
    assert.ok(!hasNoteMarker("الحديث ١٢", "١"));
  });
});

describe("parseSahihMusnad", () => {
  const pages = [
    page(1, 5, ["مقدمة الكتاب: الحمد لله.", "قوله تعالى: {لا يُعد هذا} الآية ١."]),
    page(10, 15, [
      '"سورة البقرة":',
      "قوله تعالى:",
      "{أَفَتَطْمَعُونَ أَنْ يُؤْمِنُوا لَكُمْ}",
      "الآية ٧٥.",
      "قال البخاري١: حدثنا...",
      "قوله تعالى: {فَوَيْلٌ لِلَّذِينَ يَكْتُبُونَ الْكِتَابَ بِأَيْدِيهِمْ} الآية ٧٩. قال ابن جرير: حدثنا...",
    ], ["١ ج٨ ص١٦٦.", "٢ انظر تفسير ابن كثير."]),
    page(11, 16, [
      "...تتمة الحديث، والحديث صحيح٢.",
      "قوله تعالى: {وَالَّذِينَ يُتَوَفَّوْنَ مِنْكُمْ} الآيات ٢٣٤-٢٤٠ إلى قوله {وَصِيَّةً لِأَزْوَاجِهِمْ} قال أحمد: حدثنا...",
      "[سورة الفتح]",
      "قال الإمام أحمد: حدثنا... فنزلت {إِنَّا فَتَحْنَا لَكَ فَتْحًا مُبِينًا}",
      "أهم المراجع",
      "قوله تعالى: {بعد النهاية} الآية ٢.",
    ], ["٢ أخرجه مسلم."]),
  ];
  const { entries, problems } = parseSahihMusnad(pages, NAMES);

  test("skips the introduction and the references, and reads each entry's ayahs and quote", () => {
    assert.deepEqual(problems, []);
    assert.deepEqual(
      entries.map((e) => e.slice(0, 4)),
      [
        [2, 75, 75, "{أَفَتَطْمَعُونَ أَنْ يُؤْمِنُوا لَكُمْ}"],
        [2, 79, 79, "{فَوَيْلٌ لِلَّذِينَ يَكْتُبُونَ الْكِتَابَ بِأَيْدِيهِمْ}"],
        [2, 234, 240, "{وَالَّذِينَ يُتَوَفَّوْنَ مِنْكُمْ} إلى قوله {وَصِيَّةً لِأَزْوَاجِهِمْ}"],
        [48, 0, 0, ""],
      ],
    );
  });

  test("keeps the text, across a page, and gives each footnote to the entry that marks it", () => {
    assert.deepEqual(entries[0][4], ["قال البخاري١: حدثنا..."]);
    assert.deepEqual(entries[0][5], [[15, "١ ج٨ ص١٦٦."]]);
    assert.deepEqual(entries[1][4], ["قال ابن جرير: حدثنا...", "...تتمة الحديث، والحديث صحيح٢."]);
    // An unmarked note goes to the page's last entry; the marked one on the next page to its owner.
    assert.deepEqual(entries[1][5], [[15, "٢ انظر تفسير ابن كثير."], [16, "٢ أخرجه مسلم."]]);
    assert.deepEqual([entries[1][6], entries[1][7]], [10, 15]);
    assert.deepEqual(entries[2][4], ["قال أحمد: حدثنا..."]);
  });

  test("a surah given without a quote opens an entry with its first line, for the caller to locate", () => {
    assert.deepEqual(entries[3][4], ["قال الإمام أحمد: حدثنا... فنزلت {إِنَّا فَتَحْنَا لَكَ فَتْحًا مُبِينًا}"]);
  });
});
