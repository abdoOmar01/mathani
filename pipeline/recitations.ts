// Builds pipeline/sources/recitations/<id>.json: when each ayah starts in the recordings
// (src/lib/reciters.ts), from the timing APIs of mp3quran.net and Quran.com. Run it only to refresh those
// files, which are committed: the site build reads them and never contacts either.
// Usage: node pipeline/recitations.ts [id…]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { opensWithBasmala, RECORDINGS, type RecitationTimes, type Recording } from "../src/lib/reciters.ts";
import { ROOT } from "./common.ts";
import { quranWords } from "./quote.ts";
import { readMushaf } from "./riwayat.ts";

export const RECITATIONS_DIR = join(ROOT, "pipeline/sources/recitations");
const MP3QURAN_API = "https://www.mp3quran.net/api/v3/ayat_timing";
const QURAN_COM_API = "https://api.quran.com/api/qdc/audio/reciters";

/** An entry of the API; ayah 0, when there is one, is what is recited before the first ayah. */
export interface Timing {
  ayah: number;
  start_time: number;
  end_time: number;
}

/**
 * A surah's times (see RecitationTimes) from the API's entries; throws unless they are the surah's
 * `count` ayahs in order, each starting after the one before.
 */
export function surahTimes(entries: Timing[], riwaya: string, surah: number, count: number): number[] {
  const ayahs = entries.filter((e) => e.ayah > 0).sort((a, b) => a.ayah - b.ayah);
  const where = `${riwaya} ${surah}`;
  if (ayahs.length !== count || ayahs.some((e, i) => e.ayah !== i + 1)) throw new Error(`${where}: ${ayahs.length} ayahs, expected ${count}`);
  const starts = ayahs.map((e) => e.start_time);
  // From the top of the file for the basmala; else (al-Tawba, Hafs's al-Fatiha) from the first ayah.
  const times = [opensWithBasmala(riwaya, surah) ? 0 : starts[0], ...starts, ayahs.at(-1)!.end_time];
  if (times.some((t, i) => !Number.isInteger(t) || t < 0 || (i > 1 && t <= times[i - 1]))) throw new Error(`${where}: times out of order`);
  return times;
}

/** Quran.com's answer for a surah, as entries like mp3quran's. */
export interface QuranComTimings {
  audio_files: { verse_timings: { verse_key: string; timestamp_from: number; timestamp_to: number }[] }[];
}
export const fromQuranCom = (answer: QuranComTimings): Timing[] =>
  answer.audio_files[0].verse_timings.map((v) => ({ ayah: Number(v.verse_key.split(":")[1]), start_time: v.timestamp_from, end_time: v.timestamp_to }));

async function fetchTimings({ from, read }: Recording["timing"], surah: number, attempt = 1): Promise<Timing[]> {
  // Quran.com leaves the ayahs' times out unless the words' (segments) are asked for.
  const url = from === "mp3quran" ? `${MP3QURAN_API}?surah=${surah}&read=${read}` : `${QURAN_COM_API}/${read}/audio_files?chapter=${surah}&segments=true`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": "quran-sciences-app/0.1" }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const answer: unknown = await res.json();
    return from === "mp3quran" ? (answer as Timing[]) : fromQuranCom(answer as QuranComTimings);
  } catch (e) {
    if (attempt >= 4) throw new Error(`${from}'s timings of read ${read}, surah ${surah}: ${e}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
    return fetchTimings({ from, read }, surah, attempt + 1);
  }
}

// Quran.com's recording of Abdul Basit is everyayah.com's files, one per ayah, joined end to end, and its times
// are the lengths of those files at 192 kbps, 24 bytes a ms, added up. Each file ends in a tag that is not
// sound, though, so the times fall behind by 5 ms an ayah: 1.2 s by the end of a surah of 227. Checked against the
// sound of nine ayahs across three surahs, they are right to 80 ms with the tags taken out.
const BYTES_PER_MS = 24;
const TAG_BYTES = 128;
const withoutTags = (times: number[]) => times.map((t, ayah) => (ayah > 1 ? t - Math.round(((ayah - 1) * TAG_BYTES) / BYTES_PER_MS) : t));

/**
 * al-Baqara by Abdul Basit, whose times Quran.com has wrong from its 13th ayah on: some fifty ayahs, short or
 * long, are given about ten seconds each, so that by the last the times are 17 minutes behind. The file played
 * (Recording.files) is the same recording, with the basmala; so each ayah starts where the lengths of those before
 * it add up to, from where the first starts. Checked against the sound of all 286: right to 10 ms.
 */
const BAQARA_START = 4470;
async function baqaraTimes(r: Recording): Promise<number[]> {
  const lengths: number[] = [];
  let next = 0;
  const worker = async () => {
    while (next < 286) {
      const i = next++;
      const url = `${r.basmala}/002${String(i + 1).padStart(3, "0")}.mp3`;
      const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      lengths[i] = (Number(res.headers.get("content-length")) - TAG_BYTES) / BYTES_PER_MS;
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  const times = [0, BAQARA_START];
  for (const ms of lengths) times.push(times.at(-1)! + ms);
  return times.map(Math.round);
}

/** The ayah count of each surah in a riwaya's own numbering. */
const countsOf = (riwaya: string) => (riwaya === "hafs" ? quranWords().counts : readMushaf(riwaya).surahs.map((s) => s.ayah_count));

async function build(r: Recording) {
  const counts = countsOf(r.riwaya);
  const times: RecitationTimes = [];
  let next = 0;
  const worker = async () => {
    while (next < 114) {
      const s = next++;
      if (r.files?.[s + 1]) times[s] = await baqaraTimes(r);
      else {
        const published = surahTimes(await fetchTimings(r.timing, s + 1), r.riwaya, s + 1, counts[s]);
        times[s] = r.timing.from === "quran.com" ? withoutTags(published) : published;
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  mkdirSync(RECITATIONS_DIR, { recursive: true });
  // One surah per line, so a time can be corrected by hand.
  writeFileSync(join(RECITATIONS_DIR, `${r.id}.json`), `[\n${times.map((t) => JSON.stringify(t)).join(",\n")}\n]\n`);
  console.log(`${r.id}: ${times.reduce((n, t) => n + t.length - 2, 0)} ayahs`);
}

if (import.meta.main) {
  const only = process.argv.slice(2);
  for (const r of RECORDINGS) if (!only.length || only.includes(r.id)) await build(r);
}
