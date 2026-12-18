import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { parseNawasikh, refsIn, type Locate } from "./naskh.ts";
import type { BookPage } from "./nuzul.ts";

/** Tanzil's names for the surahs these tests use; the others are left empty. */
const NAMES = Array.from({ length: 114 }, () => "");
Object.assign(NAMES, { 1: "البقرة", 3: "النساء", 8: "التوبة", 75: "الإنسان" });

const page = (id: number, printed: number, lines: string[], notes: string[] = []): BookPage => ({ id, printed, lines, notes });

describe("refsIn", () => {
  test("reads single ayahs, ranges, lists and other surah names", () => {
    assert.deepEqual(refsIn("نسختها [البقرة: ٨٣] ثم [التوبة: ٢٩ - ٣٠] و[النساء: ١٥، ١٦] و[ن: ٤٤] و[لا شيء: ٣]", NAMES), [
      [2, 83, 83],
      [9, 29, 30],
      [4, 15, 16],
      [68, 44, 44],
      [0, 3, 3],
    ]);
  });
});

describe("parseNawasikh", () => {
  const pages = [
    page(5, 9, ["الباب الأول في بيان النسخ", "قوله تعالى: ما نَنْسَخْ مِنْ آيَةٍ [البقرة: ١٠٦] من الكلام في النسخ عامة."]),
    page(30, 34, [
      "الباب العاشر باب ذكر الآيات اللواتي ادّعي عليهنّ النّسخ في سورة البقرة",
      "وهذه كلمة في أول الباب.",
      "[ذكر الآية الأولى]",
      "قوله تعالى: وَمِمَّا رَزَقْناهُمْ يُنْفِقُونَ [البقرة: ٣].",
      "قال قوم: نسختها آية الزكاة [التوبة: ١٠٣] (١). وهي مثل قوله: أَنْفِقُوا مِمَّا رَزَقْناكُمْ [البقرة: ٢٥٤]. والصحيح أنها محكمة.",
    ], ["(١) أخرجه الطبري."]),
    page(31, 35, [
      "وتتمة الكلام في الآية الأولى.",
      "***",
      "[ذكر الآية الثانية]",
      "قوله تعالى: الطَّلاقُ مَرَّتانِ قد زعم قوم أنها منسوخة.",
      "الباب الحادي عشر باب ذكر ما ادّعي عليه النسخ في سورة (هل أتى)",
      "قوله تعالى: وَيُطْعِمُونَ الطَّعامَ [الإنسان: ٨]. زعم بعضهم أنه منسوخ بآية السيف.",
      "فهرس الموضوعات",
      "[ذكر الآية الثالثة]",
    ]),
  ];
  const located: [string, number, number][] = [];
  const locate: Locate = (quote, surah, around) => {
    located.push([quote, surah, around]);
    return quote.startsWith("الطَّلاقُ") ? 229 : null;
  };
  const { entries, problems } = parseNawasikh(pages, NAMES, locate);

  test("skips the chapters on naskh in general and the index, and reads each ayah of each surah chapter", () => {
    assert.deepEqual(
      entries.map((e) => e.slice(0, 3)),
      [
        [2, 3, 3],
        [2, 229, 229],
        [76, 8, 8],
      ],
    );
  });

  test("cites as abrogating only the references a sentence of naskh gives", () => {
    assert.deepEqual(entries[0][3], ["9:103"]);
    assert.deepEqual(entries[2][3], []);
  });

  test("keeps the text across a page, its footnotes and its first page", () => {
    assert.deepEqual(entries[0][4].slice(1), [
      "قال قوم: نسختها آية الزكاة [التوبة: ١٠٣] (١). وهي مثل قوله: أَنْفِقُوا مِمَّا رَزَقْناكُمْ [البقرة: ٢٥٤]. والصحيح أنها محكمة.",
      "وتتمة الكلام في الآية الأولى.",
    ]);
    assert.deepEqual(entries[0][5], [[34, "(١) أخرجه الطبري."]]);
    assert.deepEqual([entries[0][6], entries[0][7]], [30, 34]);
    assert.deepEqual([entries[2][6], entries[2][7]], [31, 35]);
  });

  test("locates an entry with no reference by its quote, near the entry before it", () => {
    assert.deepEqual(located, [["الطَّلاقُ مَرَّتانِ قد زعم قوم أنها منسوخة.", 2, 3]]);
    assert.deepEqual(problems, ["located by its quote: 2:229 «الطَّلاقُ مَرَّتانِ قد زعم قوم أنها منسوخة.»"]);
  });
});

describe("parseNawasikh: the ayahs cited as abrogating, and a chapter's edges", () => {
  const names = [...NAMES];
  names[17] = "الكهف";
  const { entries, problems } = parseNawasikh(
    [
      page(40, 50, [
        "الباب الثاني عشر باب ذكر الآيات اللواتي ادّعي عليهنّ النّسخ في سورة البقرة",
        "وفي هذه السورة آيات ادّعي عليها النسخ (١).",
        "[ذكر الآية الأولى]",
        "قوله تعالى: فَاعْفُوا وَاصْفَحُوا [البقرة: ١٠٩] قال المفسرون: ثم نسخ العفو والصفح",
        "بقوله: قاتِلُوا الَّذِينَ لا يُؤْمِنُونَ [التوبة: ٢٩] (٢).",
        "[ذكر الآية الثانية]",
        "قوله تعالى: وَقاتِلُوا فِي سَبِيلِ اللَّهِ [البقرة: ١٩٠].",
        "وفي ناسخها قولان:",
        "الأول: قوله: وَاقْتُلُوهُمْ حَيْثُ ثَقِفْتُمُوهُمْ [البقرة: ١٩١].",
        "والثاني: فَاقْتُلُوا الْمُشْرِكِينَ [التوبة: ٥].",
        "وهذا كقوله: لا إِكْراهَ فِي الدِّينِ [البقرة: ٢٥٦].",
        "[ذكر الآية الثالثة]",
        "قوله تعالى: وَلا تَأْكُلُوا أَمْوالَكُمْ [البقرة: ١٨٨]. وهو باق غير منسوخ، وهو المراد بقوله: وَآتُوا الْيَتامى [النساء: ٢]. ولو كان مثل هذا ناسخا لكان قوله: فَمَنْ لَمْ يَجِدْ [النساء: ٩٢] ناسخا.",
        "... فأما سورة الكهف: فليس فيها منسوخ إلا أن السدي يزعم أن قوله: فَمَنْ شاءَ فَلْيُؤْمِنْ [الكهف: ٢٩] منسوخ بقوله: وَما تَشاؤُنَ [الإنسان: ٣٠].",
      ], ["(١) إسناده ضعيف.", "(٢) أخرجه الطبري."]),
    ],
    names,
  );

  test("opens an entry for a surah taken up inside the chapter before it", () => {
    assert.deepEqual(
      entries.map((e) => e.slice(0, 3)),
      [
        [2, 109, 109],
        [2, 190, 190],
        [2, 188, 188],
        [18, 29, 29],
      ],
    );
    assert.equal(entries[3][4][0].slice(0, 15), "فأما سورة الكهف");
    assert.deepEqual(problems, []);
  });

  test("cites a reference on the line after its word of naskh, and the items of a list of abrogating ayahs", () => {
    assert.deepEqual(entries[0][3], ["9:29"]);
    assert.deepEqual(entries[1][3], ["2:191", "9:5"]);
    assert.deepEqual(entries[3][3], ["76:30"]);
  });

  test("cites no reference whose naskh is denied or only supposed", () => {
    assert.deepEqual(entries[2][3], []);
  });

  test("leaves out a footnote of the chapter's opening words", () => {
    assert.deepEqual(entries[0][5], [[50, "(٢) أخرجه الطبري."]]);
    assert.deepEqual(entries.slice(1).flatMap((e) => e[5]), []);
  });
});
