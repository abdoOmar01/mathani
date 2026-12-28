// What pipeline/manar.ts sets by hand in «منار الهدى» (pipeline/waqf.ts): slips of Shamela's copy, and
// the quotes the parser can't put on their words by itself. A slip of the quote was checked against
// Shamela's copy of another print of the book (دار الكتب العلمية, https://shamela.ws/book/38091).
import type { ManarItem, Place, TextFix } from "./waqf.ts";

export const MANAR_FIXES: TextFix[] = [
  // Quotes whose words fell outside the braces, or out of the text.
  { page: 52, from: "والوقف على {لا} قبيح", to: "والوقف على {لا} [٢] قبيح" }, // four of 2:2, without their number
  { page: 52, from: "والوقف على {رَيْبَ} تام", to: "والوقف على {رَيْبَ} [٢] تام" },
  { page: 52, from: "والوقف على {فِيهِ} تام", to: "والوقف على {فِيهِ} [٢] تام" },
  { page: 52, from: "لِلْمُتَّقِينَ {(٢)} تام", to: "{لِلْمُتَّقِينَ (٢)} [٢] تام" },
  { page: 802, from: "{وَاقِعٍ (١)} للكافرين) [٢] حسن", to: "{لِلْكَافِرِينَ} [٢] حسن" },
  { page: 53, from: "بِالْغَيْبِ {} [٣]", to: "{بِالْغَيْبِ} [٣]" },
  { page: 53, from: "يُوقِنُونَ {(٤)} [٤]", to: "{يُوقِنُونَ (٤)} [٤]" },
  { page: 59, from: "يَسْتَهْزِئُ {بِهِمْ} [١٥]", to: "{يَسْتَهْزِئُ بِهِمْ} [١٥]" },
  { page: 96, from: "{((} [١٩٦]", to: "{لِلَّهِ} [١٩٦]" }, // the other print: «لله كاف ومثله من الهدي»
  { page: 191, from: "{((} [١٣٥]", to: "{لِلَّهِ} [١٣٥]" }, // «لله ليس بوقف، لأن ولو على أنفسكم مبالغة فيما قبله»
  // Another word than the one he discusses.
  { page: 68, from: "{تهتدون (٥١)} [٥١]", to: "{ظَالِمُونَ (٥١)} [٥١]" }, // 2:53's word, which has its own line
  { page: 152, from: "{مسومين (١٢٧)} [١٢٧]", to: "{خَائِبِينَ (١٢٧)} [١٢٧]" }, // «خائبين تام: إن جعل أو يتوب عليهم…»
  { page: 208, from: "{لَأَقْتُلَنَّكَ} [٢٧] جائز", to: "{لِأَقْتُلَكَ} [٢٨] جائز" }, // after «من المتقين» in the other print
  { page: 494, from: "{بصيرٌ (٦٢)} [٦٢]", to: "{الْكَبِيرُ (٦٢)} [٦٢]" },
  { page: 438, from: "{ثَوَابًا} [٤٦] ليس", to: "{ثَوَابًا} [٤٤] ليس" }, // before «عقبًا»
  { page: 806, from: "أَنْصَارًا (٢٥)} [٥]", to: "أَنْصَارًا (٢٥)} [٢٥]" },
  { page: 809, from: "رَصَدًا (٢٧)} [٧]", to: "رَصَدًا (٢٧)} [٢٧]" },
  { page: 822, from: "سَبِيلًا (١٩)} [٢٩]", to: "سَبِيلًا (٢٩)} [٢٩]" },
  { page: 820, from: "{عَلَى حُبِّهِ} [١٣] حسن", to: "{عَلَى الْأَرَائِكِ} [١٣] حسن" },
  { page: 139, from: "آخره ليس بوقف", to: "{آخِرَهُ} [٧٢] ليس بوقف" },
  { page: 712, from: "{عَرَّفَهَا لَهُمْ} [٨]", to: "{فَتَعْسًا لَهُمْ} [٨]" }, // «فتعسا لهم ليس بوقف وإن زعمه بعضهم»
  { page: 641, from: "{(} [١]", to: "{ص} [١]" },
  { page: 507, from: "{((} [٨٥]", to: "{لِلَّهِ} [٨٥]" }, // «لله أحسن منه، وقال أبو عمرو: كاف»
  { page: 526, from: "[٢٠] نام، ولا وقف", to: "[٢٠] تام، ولا وقف" },
  { page: 822, from: "{فِي رَحْمَتِهِ} كاف", to: "{فِي رَحْمَتِهِ} [٣١] كاف" },
  { page: 824, from: "{وَأَمْوَاتًا} (٢٦)} [٢٦]", to: "{وَأَمْوَاتًا (٢٦)} [٢٦]" },
  { page: 833, from: "و «تولى» ليس بوقف", to: "و {تَوَلَّى} [١] ليس بوقف" },
  { page: 849, from: "الأولى ليس بوقف لأنَّ قوله: «صحف", to: "{الْأُولَى} [١٨] ليس بوقف لأنَّ قوله: «صحف" },
  // قريش follows الفيل without its heading.
  { page: 870, from: "{وَالصَّيْفِ (٢)} [٢]", to: "[سورة قريش]\n{وَالصَّيْفِ (٢)} [٢]" },
  // Ayahs of other surahs, quoted without their names: no place of this one.
  { page: 146, from: "يَكْتُمُ إِيمَانَهُ} [٢٨]", to: "يَكْتُمُ إِيمَانَهُ} [غافر: ٢٨]" },
  { page: 199, from: "عَلَيْهِ قِطْرًا (٩٦)} [٩٦]", to: "عَلَيْهِ قِطْرًا (٩٦)} [الكهف: ٩٦]" },
  { page: 524, from: "{فَمَالِ هَؤُلَاءِ الْقَوْمِ} [٧٨] في النساء", to: "{فَمَالِ هَؤُلَاءِ الْقَوْمِ} [النساء: ٧٨]" },
  { page: 524, from: "{مَالِ هَذَا الْكِتَابِ} [٤٩] في الكهف", to: "{مَالِ هَذَا الْكِتَابِ} [الكهف: ٤٩]" },
  { page: 701, from: "{حم (١) تَنْزِيلُ الْكِتَابِ} [٢]", to: "{تَنْزِيلُ الْكِتَابِ} [٢]" },
  // Two parts of an ayah in one quote: he rules on the end of the second.
  { page: 431, from: "{ذَاتَ الْيَمِينِ .... ذَاتَ الشِّمَالِ} [١٧]", to: "{ذَاتَ الشِّمَالِ} [١٧]" },
  // Rulings numbered as if they went on with the list before them.
  { page: 295, from: "١٨ - {عَاهَدْتُمْ", to: "{عَاهَدْتُمْ" },
  { page: 295, from: "١٨ - {غَيْرُ مُعْجِزِي", to: "{غَيْرُ مُعْجِزِي" },
  { page: 295, from: "١٩ - {الْكَافِرِينَ", to: "{الْكَافِرِينَ" },
  { page: 295, from: "٢٠ - {يَوْمَ الْحَجِّ", to: "{يَوْمَ الْحَجِّ" },
  // One quote over two ayahs: he rules on the end of the first.
  { page: 68, from: "{الْخَاشِعِينَ (٤٥) الَّذِينَ} [٤٥، ٤٦]", to: "{الْخَاشِعِينَ (٤٥)} [٤٥]" },
];

/** By "page:quote" as the book has it. null: no ruling there, only mentioned. */
export const PLACES_BY_HAND: Record<string, Place | Place[] | null> = {
  // «ومثله» in being left out of the count of ayahs, not in the ruling.
  "191:وَلَا الْمَلَائِكَةُ الْمُقَرَّبُونَ": null,
  // «الثاني»: the one in the next ayah.
  // Only their place in the count of ayahs, and a point of grammar or style.
  "510:بِالْغُدُوِّ وَالْآَصَالِ (٣٦)": null,
  "510:يَذْهَبُ بِالْأَبْصَارِ (٤٣)": null,
  "478:مَا هَؤُلَاءِ": null,
  "559:هَلْ أَدُلُّكُمْ عَلَى أَهْلِ بَيْتٍ": null,
  // Spelled «ٱلَّيْل» in the mushaf.
  "627:اللَّيْلُ": [37, 2, 2],
  // «بِمُصَيْطِرٍ» in Hafs's mushaf.
  "850:بِمُسَيْطِرٍ (٢٢)": [22, 2, 2],
  // «في الموضعين», of two ayahs.
  "872:مَا أَعْبُدُ (٣)": [[3, 3, 4], [5, 3, 4]],
  "205:مِمَّا ذُكِّرُوا بِهِ": [14, 9, 11],
};

/**
 * الفلق and الناس share one text without a quote: no stop in either before its end, but a good one at
 * each ayah's end, as the Prophet ﷺ stopped. (The rest of the page is on the sabab and virtues.)
 */
const LAST_TWO = "ليس فيهما وقف دون آخرهما وإن وقفت على رأس كل آية فحسن لما روي عن النبي - صلى الله عليه وسلم - أنَّه كان يقف على رأس كل آية منهما";
export const LAST_TWO_PAGE = { page: 874, text: LAST_TWO };
export const lastTwo = (printed: number, ends: (surah: number) => Place[]): ManarItem[] =>
  [113, 114].map((surah) => ({
    surah,
    page: LAST_TWO_PAGE.page,
    printed,
    text: `[الفلق والناس] ${LAST_TWO}.`,
    stops: ends(surah).map((place, i, all) => ({ place, grades: i < all.length - 1 ? ["حسن"] : [], conditional: false })),
  }));
