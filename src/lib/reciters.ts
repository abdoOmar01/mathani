// The reciters the reader can listen to, and where each recording is. All are murattal, streamed
// from the site that publishes them: nothing is hosted here, and nothing is in the offline download.
//
// A recording is a file per surah, with the time each ayah starts: it plays without a break from ayah to
// ayah, also with the phone locked, where every new file is a chance for the browser to stop. The times
// are fetched once by pipeline/recitations.ts, committed in pipeline/sources/recitations/ and served as
// /data/audio/<id>.json (RecitationTimes).
//
// Ayah numbers are the riwaya's own (Warsh counts 6214), as the riwaya reader shows them.

export const RECITERS = [
  { id: "husary", name: "محمود خليل الحصري" },
  { id: "abdulbasit", name: "عبد الباسط عبد الصمد" },
  { id: "minshawi", name: "محمد صديق المنشاوي" },
  { id: "banna", name: "محمود علي البنا" },
] as const;
export type ReciterId = (typeof RECITERS)[number]["id"];
export const isReciter = (r: unknown): r is ReciterId => RECITERS.some((x) => x.id === r);
export const reciterName = (id: ReciterId) => RECITERS.find((r) => r.id === id)!.name;

export interface Recording {
  id: string;
  reciter: ReciterId;
  riwaya: string; // a RiwayaKey (src/lib/prefs.ts)
  base: string; // the files' folder
  /** Where its times come from (pipeline/recitations.ts), and its number there. */
  timing: { from: "mp3quran" | "quran.com"; read: number };
  /** Its files are named 2.mp3, not 002.mp3. */
  unpadded?: boolean;
  /** Surahs played from another file than the others', whose addresses follow one rule. */
  files?: Record<number, string>;
  /** Its words are timed too (WordTimes). */
  words?: true;
  /** Its surahs start at their first ayah: the folder of the basmalas to play before them (002000.mp3). */
  basmala?: string;
}

const MP3QURAN = "https://cdn.mp3quran.net/audio";
const mp3quran = (read: number) => ({ from: "mp3quran" as const, read });
export const RECORDINGS: Recording[] = [
  { id: "husary-hafs", reciter: "husary", riwaya: "hafs", base: `${MP3QURAN}/mahmoud-husary/r1`, timing: mp3quran(118), words: true },
  { id: "husary-warsh", reciter: "husary", riwaya: "warsh", base: `${MP3QURAN}/mahmoud-husary/r3`, timing: mp3quran(120) },
  { id: "husary-qalun", reciter: "husary", riwaya: "qalun", base: `${MP3QURAN}/mahmoud-husary/r5`, timing: mp3quran(270) },
  { id: "husary-duri", reciter: "husary", riwaya: "duri", base: `${MP3QURAN}/mahmoud-husary/r4`, timing: mp3quran(269) },
  // mp3quran's copy of this one is 32 kbps. Quran.com's is 192: everyayah.com's file per ayah, joined, so
  // without the basmalas, which are played from there.
  {
    id: "abdulbasit-hafs",
    reciter: "abdulbasit",
    riwaya: "hafs",
    base: "https://download.quranicaudio.com/qdc/abdul_baset/murattal",
    timing: { from: "quran.com", read: 2 },
    unpadded: true,
    // Its al-Baqara is of a varying bitrate: a browser asked for a time in it lands up to 17 seconds away.
    // This is the same recording at a steady 192 kbps (see baqaraTimes in pipeline/recitations.ts).
    files: { 2: "https://download.quranicaudio.com/quran/abdul_basit_murattal/002.mp3" },
    words: true,
    basmala: "https://everyayah.com/data/Abdul_Basit_Murattal_192kbps",
  },
  // everyayah's copy is clearer, but numbers some ayahs wrongly (surahs 26 and 67; 67:31 is missing).
  { id: "abdulbasit-warsh", reciter: "abdulbasit", riwaya: "warsh", base: `${MP3QURAN}/abdulbasit-abdulsamad/r2`, timing: mp3quran(52) },
  { id: "minshawi-hafs", reciter: "minshawi", riwaya: "hafs", base: `${MP3QURAN}/muhammad-minshawi/r1`, timing: mp3quran(112), words: true },
  { id: "banna-hafs", reciter: "banna", riwaya: "hafs", base: `${MP3QURAN}/mahmoud-banna/r1`, timing: mp3quran(121) },
];

/** The reciters who recorded a riwaya, in order. */
export const recitersOf = (riwaya: string) => RECITERS.filter((r) => RECORDINGS.some((x) => x.reciter === r.id && x.riwaya === riwaya));

/** Whether a riwaya can be listened to. */
export const hasAudio = (riwaya: string) => RECORDINGS.some((x) => x.riwaya === riwaya);

/** The reciter's recording of a riwaya, or the first there is by another; null when none recorded it. */
export const recordingFor = (reciter: ReciterId, riwaya: string): Recording | null =>
  RECORDINGS.find((x) => x.riwaya === riwaya && x.reciter === reciter) ?? RECORDINGS.find((x) => x.riwaya === riwaya) ?? null;

/**
 * For each surah (index = surah - 1), times in its file in ms: where to start it from its opening
 * (its basmala), the start of each of its ayahs, and the end of the last one.
 */
export type RecitationTimes = number[][];
export const recitationFile = (id: string) => `/data/audio/${id}.json`;

const three = (n: number) => String(n).padStart(3, "0");
export const surahUrl = (r: Recording, surah: number) => r.files?.[surah] ?? `${r.base}/${r.unpadded ? surah : three(surah)}.mp3`;
export const basmalaUrl = (r: Recording, surah: number) => `${r.basmala}/${three(surah)}000.mp3`;

/**
 * Whether the surah opens with a basmala that is not one of its ayahs: every surah but al-Tawba, and
 * al-Fatiha where the riwaya counts it as an ayah (Hafs).
 */
export const opensWithBasmala = (riwaya: string, surah: number) => surah !== 9 && !(surah === 1 && riwaya === "hafs");

/** The ayah being recited at a time (ms) of a surah's file: 0 before the first one. */
export function ayahAt(times: number[], ms: number): number {
  const last = times.length - 2;
  let a = 0;
  while (a < last && times[a + 1] <= ms) a++;
  return a;
}

/** An ayah a listen button names: "warsh:2:255" (its data-play). */
export interface Place {
  riwaya: string;
  surah: number;
  ayah: number; // 0: the basmala before the surah
}
export const playKey = (riwaya: string, surah: number, ayah: number) => `${riwaya}:${surah}:${ayah}`;
export function parsePlayKey(key: string | undefined): Place | null {
  const m = /^([a-z]+):(\d+):(\d+)$/.exec(key ?? "");
  return m ? { riwaya: m[1], surah: Number(m[2]), ayah: Number(m[3]) } : null;
}

/** The surah's ayahs, as the recording counts them. */
export const ayahCount = (all: RecitationTimes, surah: number) => all[surah - 1].length - 2;

/**
 * Where a surah starts in a recording: 0, its basmala, or 1 when it has none, or its time in the
 * recording is not known apart from the first ayah's.
 */
export function openingOf(r: Recording, all: RecitationTimes, surah: number): 0 | 1 {
  const t = all[surah - 1];
  return opensWithBasmala(r.riwaya, surah) && (r.basmala || t[0] < t[1]) ? 0 : 1;
}

/** What is recited after a place (`by` 1) or before it (-1), across surahs; null at the mushaf's ends. */
export function placeBeside(r: Recording, all: RecitationTimes, { riwaya, surah, ayah }: Place, by: 1 | -1): Place | null {
  const to = ayah + by;
  if (to >= openingOf(r, all, surah) && to <= ayahCount(all, surah)) return { riwaya, surah, ayah: to };
  const next = surah + by;
  if (next < 1 || next > all.length) return null;
  return { riwaya, surah: next, ayah: by === 1 ? openingOf(r, all, next) : ayahCount(all, next) };
}

/** Which of two places comes first in the mushaf: negative when `a` does. */
export const comparePlaces = (a: Place, b: Place) => a.surah - b.surah || a.ayah - b.ayah;

// ---------- some ayahs alone, and repeating ----------

/** From one ayah to another, both included. */
export interface Span {
  from: Place;
  to: Place;
}
/** The surah of a place, all of it: its end is past any ayah, as their number is not known until the times are loaded. */
export const wholeSurah = (place: Place): Span => ({ from: { ...place, ayah: 1 }, to: { ...place, ayah: Infinity } });

/** Ayahs recited over and over, to memorize them: each `each` times, and all of them `rounds` times (or Infinity). */
export interface Repeat extends Span {
  each: number;
  rounds: number;
}
/** Which time it is: of the ayah, and of the whole range (from 1). */
export interface RepeatCount {
  said: number;
  round: number;
}
export const FIRST_TIME: RepeatCount = { said: 1, round: 1 };

export const inSpan = ({ from, to }: Span, place: Place) => {
  const at = { ...place, ayah: place.ayah || 1 }; // a basmala goes with its surah's first ayah
  return place.riwaya === from.riwaya && comparePlaces(at, from) >= 0 && comparePlaces(at, to) <= 0;
};

/** Where a round starts: with the surah's basmala when it is recited from its first ayah on, but not for that ayah alone. */
export const repeatStart = (r: Recording, all: RecitationTimes, { from, to }: Repeat): Place =>
  from.ayah === 1 && comparePlaces(from, to) ? { ...from, ayah: openingOf(r, all, from.surah) } : from;

/**
 * What is recited once a place has been, and which time that is: the next ayah, the same one again, or the
 * range's first. Null at the end of the last round, of the mushaf, or of the ayahs recited alone (`only`).
 */
export function placeAfter(
  r: Recording,
  all: RecitationTimes,
  place: Place,
  repeat: Repeat | null,
  count: RepeatCount,
  only: Span | null = null,
): { place: Place | null; count: RepeatCount } {
  if (!repeat) {
    const next = placeBeside(r, all, place, 1);
    // Past their end only: a seek may land a little before the first of them.
    return { place: only && next && comparePlaces(next, only.to) > 0 ? null : next, count: FIRST_TIME };
  }
  if (place.ayah && count.said < repeat.each) return { place, count: { ...count, said: count.said + 1 } };
  const { round } = count;
  if (comparePlaces(place, repeat.to) < 0) return { place: placeBeside(r, all, place, 1), count: { said: 1, round } };
  if (round >= repeat.rounds) return { place: null, count: FIRST_TIME };
  return { place: repeatStart(r, all, repeat), count: { said: 1, round: round + 1 } };
}

// ---------- the words ----------

/**
 * When each word of a surah is recited, by ayah: its words in the order recited, as the time (ms, in the
 * surah's file) of the word that follows the one before, or [word, time] of another: the reciter went back.
 * An ayah without them is empty. Written by pipeline/recitation-words.ts for the recordings
 * whose words are timed (Recording.words), and served by surah as /data/audio/words/<id>/<surah>.json.
 */
export type WordTimes = (number | [word: number, time: number])[][];
export const wordsFile = (id: string, surah: number) => `/data/audio/words/${id}/${surah}.json`;

/** The word of an ayah being recited at a time (ms), by its number in the ayah (from 0); null when it has no times. */
export function wordAt(ayah: WordTimes[number] | undefined, ms: number): number | null {
  if (!ayah?.length) return null;
  let word = -1;
  for (const [i, entry] of ayah.entries()) {
    const [w, time] = typeof entry === "number" ? [word + 1, entry] : entry;
    // The first from the ayah's own start on, which is not to the ms where its first word is; but what the
    // reciter says before it (أعوذ بالله) is none.
    if (time > ms + (i ? 0 : 1500)) break;
    word = w;
  }
  return word < 0 ? null : word;
}
