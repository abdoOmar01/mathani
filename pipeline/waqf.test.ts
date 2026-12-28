import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { GRADE_RANK, waqfNoteText } from "../src/lib/waqf.ts";
import type { QuranWords } from "./quote.ts";
import { GRADES, applyFixes, parseManar, placeManar, rulingOf, stopsOf, type ManarPage, type Paragraph } from "./waqf.ts";

const page = (id: number, lines: string[]): ManarPage => ({ id, printed: id + 3, lines });
const surahOf = (name: string) => ({ الفاتحة: 1, البقرة: 2 })[name] ?? 0;

// al-Fatiha, and a second surah with a few ayahs of others, to place words in.
const TEXT: Record<string, string> = {
  "1:1": "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ",
  "1:2": "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ",
  "1:3": "ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ",
  "2:1": "قَدْ جَآءَكُم بُرْهَـٰنٌ مِّن رَّبِّكُمْ وَشِفَآءٌ مِّن رَّبِّكُمْ",
  "2:2": "ذَٰلِكَ ٱلْكِتَـٰبُ لَا رَيْبَ فِيهِ هُدًى لِّلْمُتَّقِينَ",
  "2:3": "وَيُقِيمُونَ ٱلصَّلَوٰةَ وَيُؤْتُونَ ٱلزَّكَوٰةَ",
};
const quran: QuranWords = { counts: [3, 3], of: (s, a) => TEXT[`${s}:${a}`]?.split(" ") };
const para = (surah: number, text: string): Paragraph => ({ surah, page: 9, printed: 12, text });
const place = (...paragraphs: Paragraph[]) => placeManar(paragraphs, quran);

describe("parseManar", () => {
  test("a paragraph opens with a quote and its ayah; what follows goes on with it, over the page too", () => {
    const { paragraphs, skipped, problems } = parseManar(
      [
        page(1, ["[سورة الفاتحة]", "مكية", "- وكلمها: تسع", "١ - {الرَّحِيمِ} [٣].", "{لِلَّهِ} [٢] حسن؛ لأنَّ ما بعده", ""].filter(Boolean)),
        page(2, ["{رَبِّ} [٢] نعت له.", "فائدة: كذا.", "والوقف على {الْعَالَمِينَ (٢)} [٢] تام.", "آخر السورة تام."]),
      ],
      surahOf,
    );
    assert.deepEqual(problems, []);
    assert.deepEqual(paragraphs.map((p) => [p.surah, p.page, p.text]), [
      [1, 1, "{لِلَّهِ} [٢] حسن؛ لأنَّ ما بعده {رَبِّ} [٢] نعت له.\nفائدة: كذا."],
      [1, 2, "والوقف على {الْعَالَمِينَ (٢)} [٢] تام."],
      [1, 2, "آخر السورة تام."],
    ]);
    assert.equal(skipped.length, 3);
  });
  test("a surah out of order is reported, and a heading without brackets is read", () => {
    assert.equal(parseManar([page(1, ["[سورة البقرة]"])], surahOf).problems.length, 1);
    const { paragraphs, problems } = parseManar([page(1, ["[سورة الفاتحة]", "سورة البقرة -مدنية-", "{فِيهِ} [٢] كاف."])], surahOf);
    assert.deepEqual([problems, paragraphs[0].surah], [[], 2]);
  });
  test("«سورة والصافات» is الصافات; «الفلق والناس», one text on two surahs, is no surah's own", () => {
    const three = (n: string) => ["الفاتحة", "البقرة", "الناس"].indexOf(n) + 1;
    const { paragraphs, problems } = parseManar([page(1, ["[سورة والفاتحة]", "{رَبِّ} [٢] حسن.", "[البقرة والناس]", "ليس فيهما وقف."])], three);
    assert.deepEqual([problems, paragraphs.length], [[], 1]);
  });
  test("what a surah's opening says of its stops goes with its first stop, and gives it no grade", () => {
    const { paragraphs } = parseManar([page(1, ["[سورة الفاتحة]", "- وحروفها: كذا حرفًا، ولا وقف من أولها إلى «العالمين»، ومثله «رب».", "وشاهده كذا.", "{الْعَالَمِينَ} [٢] تام."])], surahOf);
    const [item] = placeManar(paragraphs, quran).items;
    assert.equal(item.text, "{الْعَالَمِينَ} [٢] تام.\nولا وقف من أولها إلى «العالمين»، ومثله «رب».\nوشاهده كذا.");
    assert.equal(item.stops.length, 1);
  });
  test("a quote over two ayahs stops in the second; «لا يوقف على» before the quote is its ruling", () => {
    const { items } = place(para(2, "{لِلْمُتَّقِينَ وَيُقِيمُونَ} [٢، ٣] حسن."), para(2, "ولا يوقف على: {فِيهِ} [٢]؛ لأنَّه كذا."));
    assert.equal(items[0].stops[0].place[0], 3);
    assert.deepEqual(items[1].stops[0].grades, ["ليس بوقف"]);
  });
  test("a fix must find its text", () => {
    assert.equal(applyFixes([page(1, ["ab"])], [{ page: 1, from: "a", to: "c" }])[0].lines[0], "cb");
    assert.throws(() => applyFixes([page(1, ["ab"])], [{ page: 1, from: "x", to: "c" }]));
  });
});

describe("rulingOf", () => {
  const r = (s: string) => {
    const { grades, conditional } = rulingOf(s);
    return [grades.join("/"), conditional];
  };
  test("reads the grade a text opens with", () => {
    assert.deepEqual(r(" تام؛ للابتداء بالنداء."), ["تام", false]);
    assert.deepEqual(r(" كلها حسان."), ["حسن", false]);
    assert.deepEqual(r("، (وكاف) "), ["", false]);
    assert.deepEqual(r(" ليسا بوقف؛ للعطف"), ["ليس بوقف", false]);
    assert.deepEqual(r(" أحسن مما قبله."), ["أحسن", false]);
    assert.deepEqual(r(" كاف على القراءتين."), ["كاف", false]);
    assert.deepEqual(r(" كلها وقوف حسان."), ["حسن", false]);
    assert.deepEqual(r(" في الموضعين -تام."), ["تام", false]);
    assert.deepEqual(r(" الأولى وصله؛ للاستدراك بعده."), ["الوصل أولى", false]);
    assert.deepEqual(r(" وصله أولى؛ لأن الجملة"), ["الوصل أولى", false]);
  });
  test("keeps every grade that depends on a reading, a parsing or a view", () => {
    assert.deepEqual(r(" تام إن جعل «الذين» مبتدأ، وليس بوقف إن جعل نعتًا."), ["تام/ليس بوقف", true]);
    assert.deepEqual(r(" حسن، وقيل: كاف."), ["حسن/كاف", true]);
    assert.deepEqual(r(" تام عند نافع."), ["تام", true]);
    assert.deepEqual(r(" حسن، وهو تام عند أبي عمرو."), ["حسن/تام", true]);
  });
  test("gives none for a view he reports, or a place only said not to be named", () => {
    assert.deepEqual(r(" قال أبو عمرو: كاف."), ["", false]);
    assert.deepEqual(r(" قيل: تام، ورد"), ["", false]);
    assert.deepEqual(r(" ليس بوقف منصوص عليه فلا يحسن تعمده"), ["", false]);
  });
});

describe("stopsOf", () => {
  const s = (t: string) => stopsOf(t).map((x) => [x.quote, x.ayah, x.grades.join("/")]);
  test("the quotes a paragraph opens with share its grade", () => {
    assert.deepEqual(s("{أ} [١]، و {ب} [٢]، وكذا {ج} [٢] كلها حسان"), [["أ", 1, "حسن"], ["ب", 2, "حسن"], ["ج", 2, "حسن"]]);
  });
  test("«ومثله» and «وكذا» add places with the same grade; a quote only mentioned is none", () => {
    assert.deepEqual(s("{أ} [١] كاف، ومثله: «ب»، و «ج»، وكذا «د»؛ لأنَّ «هـ» مبتدأ"), [["أ", 1, "كاف"], ["ب", null, "كاف"], ["ج", null, "كاف"], ["د", null, "كاف"]]);
    assert.deepEqual(s("{أ} [١] كاف؛ لقوله: {ب} [٢] وما بعده"), [["أ", 1, "كاف"]]);
  });
});

describe("placeManar", () => {
  test("a stop is on its words, a repeated word in the order of the ayah or as he numbers it", () => {
    const { items, unplaced } = place(para(2, "{مِنْ رَبِّكُمْ} [١] حسن."), para(2, "{مِنْ رَبِّكُمْ} [١] كاف."), para(2, "{فِيهِ} [٢] تام."));
    assert.deepEqual(unplaced, []);
    assert.deepEqual(items.map((i) => i.stops.map((x) => x.place)), [[[1, 3, 4]], [[1, 6, 7]], [[2, 4, 4]]]);
    assert.deepEqual(place(para(2, "{مِنْ رَبِّكُمْ} [١] الثاني حسن.")).items[0].stops[0].place, [1, 6, 7]);
    assert.equal(place(para(2, "{مِنْ رَبِّكُمْ} [١] في الموضعين حسن.")).items[0].stops.length, 2);
  });
  test("a word «ومثله» adds is taken only between its stop and the next", () => {
    const next = para(2, "{الزَّكَاةَ} [٣] تام.");
    const a = place(para(2, "{فِيهِ} [٢] حسن، ومثله «الصلاة»."), next);
    assert.deepEqual(a.items[0].stops.map((x) => x.place), [[2, 4, 4], [3, 1, 1]]);
    const b = place(para(2, "{فِيهِ} [٢] حسن، ومثله «برهان»."), next);
    assert.deepEqual([b.items[0].stops.length, b.left.length], [1, 1]);
  });
  test("a misnumbered ayah is put right and reported; a quote found nowhere is not placed", () => {
    const { items, moved } = place(para(2, "{فِيهِ} [٣] تام."));
    assert.deepEqual([items[0].stops[0].place, moved.length], [[2, 4, 4], 1]);
    assert.equal(place(para(2, "{يَوْمَ التَّنَادِ} [٢] تام.")).unplaced.length, 1);
  });
  test("a round ayah number that lost its zero is put right, in the text too", () => {
    const words = (a: number) => (a === 10 ? ["لَا", "يُؤْمِنُونَ"] : ["لَا", "يَعْلَمُونَ"]);
    const { items } = placeManar([para(1, "{يَعْلَمُونَ} [٩] كاف."), para(1, "{يُؤْمِنُونَ (١٠)} [١] تام؛ كذا.")], { counts: [12], of: (_, a) => words(a) });
    assert.deepEqual([items[1].stops[0].place, items[1].text], [[10, 1, 1], "{يُؤْمِنُونَ} [١٠] تام؛ كذا."]);
  });
  test("«آخر السورة» is the surah's last word", () => {
    assert.deepEqual(place(para(2, "آخر السورة تام.")).items[0].stops[0].place, [3, 3, 3]);
  });
  test("the editor's note marks and the numbers inside quotes are left out of the text", () => {
    assert.equal(place(para(1, "{الْعَالَمِينَ (٢)} [٢] تام عند نافع (١)، وَالْآَخِرِ.")).items[0].text, "{الْعَالَمِينَ} [٢] تام عند نافع، وَالْآخِرِ.");
  });
});

describe("in the app", () => {
  test("every grade has a rank", () => assert.deepEqual(GRADES.filter((g) => !GRADE_RANK[g]), []));
  test("a paragraph is shown without what is beside it", () => {
    assert.equal(waqfNoteText("{وَاقٍ} [٣٤] تام."), "");
    assert.equal(waqfNoteText("آخر السورة تام."), "");
    assert.equal(waqfNoteText("والوقف على {لا} [٢] قبيح؛ لأنَّ كذا."), "قبيح؛ لأنَّ كذا.");
    assert.equal(waqfNoteText("{يُنْجِيهِ كَلَّا} [١٤، ١٥] حسن."), "");
    assert.equal(waqfNoteText("{حَقٌّ} [٥] حسن؛ للفصل."), "حسن؛ للفصل.");
    assert.equal(waqfNoteText("{أ} [١]، و {ب} [١] كلها حسان."), "{أ} [١]، و {ب} [١] كلها حسان.");
  });
});
