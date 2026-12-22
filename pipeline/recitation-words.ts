// Builds pipeline/sources/recitations/words/<recording>.json: when each word is recited, for the reader
// to follow it (WordTimes in src/lib/reciters.ts), from Quran.com's word times. Only the recordings of
// WORD_SOURCES have them; a surah whose times cannot be trusted has none, and is followed ayah by ayah.
// Run it only to refresh those files, which are committed; the site build never contacts Quran.com.
// Usage: node pipeline/recitation-words.ts [recording…]
//
// - Quran.com numbers its own words. They are Tanzil's, but for three places where it writes «بعد ما» as
//   one (JOINED).
// - A word it left out, or two it joined, share the time of the word they were counted with, by length.
// - A reciter who goes back repeats words: they come again, in his order.
// - al-Husary's and al-Minshawi's are timed in another copy of the recording than the one played, so they
//   are carried over by comparing the sound of the two (pipeline/recitation-sound.ts).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RECORDINGS, type RecitationTimes, type WordTimes } from "../src/lib/reciters.ts";
import { skeleton } from "./layout.ts";
import { quranWords } from "./quote.ts";
import { RECITATIONS_DIR } from "./recitations.ts";

export const WORDS_DIR = join(RECITATIONS_DIR, "words");
export const SOUND_FILE = join(WORDS_DIR, "sound.json");
const QURAN_COM_API = "https://api.quran.com/api/qdc/audio/reciters";

/** Where a recording's word times come from: Quran.com's reciter; `otherCopy` when its file is not ours. */
export const WORD_SOURCES: Record<string, { read: number; otherCopy?: boolean }> = {
  "abdulbasit-hafs": { read: 2 },
  "husary-hafs": { read: 6, otherCopy: true },
  "minshawi-hafs": { read: 9, otherCopy: true },
};

/** A place in a surah of Quran.com's copy, where it is in ours (ms), and how surely (1: the same sound). */
export type SoundPoint = [theirs: number, ours: number, match: number];

/** A surah's words as Quran.com times them: [word (from 1), start, end], a word again when it is repeated. */
export interface WordTimings {
  url: string;
  ayahs: { from: number; to: number; segments: number[][] }[];
}

interface Answer {
  audio_files: { audio_url: string; verse_timings: { timestamp_from: number; timestamp_to: number; segments: number[][] | null }[] }[];
}

export async function fetchWordTimings(read: number, surah: number, attempt = 1): Promise<WordTimings> {
  try {
    const res = await fetch(`${QURAN_COM_API}/${read}/audio_files?chapter=${surah}&segments=true`, {
      headers: { "User-Agent": "quran-sciences-app/0.1" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const file = ((await res.json()) as Answer).audio_files[0];
    return {
      url: file.audio_url,
      ayahs: file.verse_timings.map((v) => ({ from: v.timestamp_from, to: v.timestamp_to, segments: v.segments ?? [] })),
    };
  } catch (e) {
    if (attempt >= 4) throw new Error(`Quran.com's word times of read ${read}, surah ${surah}: ${e}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
    return fetchWordTimings(read, surah, attempt + 1);
  }
}

// ---------- the time in our copy ----------

/** Under this the two sounds are not the same: the place is not counted. */
export const MIN_MATCH = 0.8;
/** Two places nearer than this (ms) are as near as they are measured. */
export const NEAREST = 5000;
/** A shift between two places larger than this (ms), and than the drift of the tape, is a cut. */
const CUT = 100;
const DRIFT = 0.03;

/**
 * Turns Quran.com's time into ours, by the places compared: along the line between the two around it. Where
 * something was cut from one of the copies between two places, all but next to each other, the shift is
 * halfway; if the cut could not be placed so closely, the times between the two are not known (null).
 */
export function soundMap(points: SoundPoint[]): (theirs: number) => number | null {
  const good = points.filter((p) => p[2] >= MIN_MATCH).sort((a, b) => a[0] - b[0]);
  return (t) => {
    if (!good.length) return null;
    const i = good.findIndex((p) => p[0] >= t);
    if (i === 0) return Math.round(t + good[0][1] - good[0][0]);
    if (i < 0) return Math.round(t + good.at(-1)![1] - good.at(-1)![0]);
    const [a, b] = [good[i - 1], good[i]];
    const [from, to] = [a[1] - a[0], b[1] - b[0]];
    const part = (t - a[0]) / (b[0] - a[0]);
    if (Math.abs(to - from) > Math.max(CUT, DRIFT * (b[0] - a[0]))) {
      return b[0] - a[0] > NEAREST ? null : Math.round(t + (part < 0.5 ? from : to));
    }
    return Math.round(t + from + (to - from) * part);
  };
}

/**
 * Whether an ayah's bound by Quran.com, in our copy's time, is where our copy's own times have it. Those are
 * right by a third copy of the sound (everyayah.com's file per ayah): to 70 ms in 36 of the 38 ayahs checked,
 * those the two disagree most on. Quran.com's come in the pause before that, up to some seconds; elsewhere they are wrong, as
 * by up to 14 seconds in al-Minshawi's surah 13, and the times of the words between them too.
 */
const inAyah = (theirs: number | null | undefined, ours: number) => theirs != null && theirs > ours - 3000 && theirs < ours + 600;

// ---------- the words ----------

/** The word, by Quran.com's number (from 1), that is two of Tanzil's. */
const JOINED: Record<string, number> = { "2:181": 3, "8:6": 4, "13:37": 8 };
/** More words than this without a time, one after the other, and the ayah has none. */
const MAX_UNTIMED = 3;

/**
 * An ayah's words as they are recited: [word (from 0), start], in Quran.com's time; empty when too many
 * have no time of their own.
 */
export function wordStarts(key: string, { from, to, segments }: WordTimings["ayahs"][number], words: string[]): [word: number, start: number][] {
  const joined = JOINED[key];
  // A few of its entries are cut short, or lie in another ayah.
  const timed = segments
    .filter((s) => s.length === 3 && s[1] >= from - 300 && s[1] < to && s[0] >= 1)
    .sort((a, b) => a[1] - b[1])
    .map(([w, start]) => ({ words: joined && w === joined ? [w - 1, w] : [joined && w > joined ? w : w - 1], start }))
    .filter((s) => s.words.at(-1)! < words.length);
  if (!timed.length) return [];
  const known = new Set(timed.flatMap((s) => s.words));
  const untimed = words.map((_, i) => i).filter((i) => !known.has(i));
  // Each goes with the word before it, where that is last said; those before any other, with the first.
  const lead = untimed.filter((w, i) => w === i);
  timed[0].words.unshift(...lead);
  for (const w of untimed.slice(lead.length)) timed.findLast((s) => s.words.includes(w - 1))!.words.push(w);
  if (timed.some((s) => s.words.length > MAX_UNTIMED + 1)) return [];
  const out: [number, number][] = [];
  timed.forEach((s, k) => {
    const end = timed[k + 1]?.start ?? to;
    const sizes = s.words.map((w) => Math.max(skeleton(words[w]).length, 1)); // «أو» has none
    const total = sizes.reduce((a, b) => a + b, 0);
    let at = s.start;
    s.words.forEach((w, j) => {
      const last = out.at(-1);
      if (!last || (at > last[1] && w !== last[0])) out.push([w, Math.round(at)]);
      at += ((end - s.start) * sizes[j]) / total;
    });
  });
  return out;
}

/** An ayah's words as they are kept: only the time of a word that follows the one before it. */
export const packWords = (starts: (readonly [word: number, start: number])[]): WordTimes[number] =>
  starts.map(([w, t], i) => (w === (i ? starts[i - 1][0] + 1 : 0) ? t : [w, t]));

if (import.meta.main) {
  const only = process.argv.slice(2);
  const text = quranWords();
  for (const { id } of RECORDINGS) {
    const source = WORD_SOURCES[id];
    if (!source || (only.length && !only.includes(id))) continue;
    const times = JSON.parse(readFileSync(join(RECITATIONS_DIR, `${id}.json`), "utf8")) as RecitationTimes;
    const sound = source.otherCopy ? (JSON.parse(readFileSync(SOUND_FILE, "utf8")) as Record<string, SoundPoint[][]>)[id] : null;
    const surahs: WordTimes[] = [];
    const left: string[] = [];
    let next = 0;
    const worker = async () => {
      while (next < 114) {
        const s = next++;
        const ours = sound && soundMap(sound[s]);
        const timings = await fetchWordTimings(source.read, s + 1);
        surahs[s] = timings.ayahs.map((a, i) => {
          // In the same copy only the ayah's start may differ (baqaraTimes): the words go with it.
          const [start, end] = [times[s][i + 1], times[s][i + 2]];
          const starts = wordStarts(`${s + 1}:${i + 1}`, ours ? a : { ...a, to: a.from + end - start }, text.of(s + 1, i + 1)!).map(
            ([w, t]) => [w, ours ? ours(t) : Math.round(t - a.from + start)] as const,
          );
          // In order, but at a cut, whose place is known to some seconds.
          const known = starts.length > 0 && starts.every((x, k) => x[1] !== null && (!k || x[1] > starts[k - 1][1]!));
          // The surah's bounds may be farther off: the first ayah's may be the basmala's, or what comes before it
          // (al-Husary's al-Fatiha), and there may be silence after the last.
          const first = i === 0 || (inAyah(ours?.(a.from), start) && (starts[1]?.[1] ?? end) > start);
          const last = i === timings.ayahs.length - 1 || inAyah(ours?.(a.to), end);
          if (known && (!ours || (first && last))) return packWords(starts as [number, number][]);
          left.push(`${s + 1}:${i + 1}`);
          return [];
        });
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    mkdirSync(WORDS_DIR, { recursive: true });
    // One surah per line.
    writeFileSync(join(WORDS_DIR, `${id}.json`), `[\n${surahs.map((x) => JSON.stringify(x)).join(",\n")}\n]\n`);
    console.log(`${id}: ${surahs.flat().filter((a) => a.length).length} ayahs; without word times: ${left.join(", ") || "none"}`);
  }
}
