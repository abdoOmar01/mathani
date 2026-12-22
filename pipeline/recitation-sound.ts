// Builds pipeline/sources/recitations/words/sound.json: how the time runs in our copies of the
// recordings (MP3Quran's) against Quran.com's copies of the same ones, whose words are timed.
//
// The two are the same recitation, but not played at quite the same speed, nor cut alike: theirs starts some
// seconds off ours, drifts by up to twenty over a surah, and here and there jumps. So the sound itself is
// compared: a few seconds of theirs are looked for in ours (their loudness, every 10 ms, where the
// correlation is best), first at places spread over the surah, then halfway between each two, and so on
// until what is halfway is where the two around it put it. pipeline/recitation-words.ts goes by them.
//
// Run once, like the other fetches of sources; needs ffmpeg. It downloads only those seconds (range
// requests), some hundreds of MB for both recordings. Usage: node pipeline/recitation-sound.ts [recording…]
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RECORDINGS, surahUrl, type RecitationTimes, type Recording } from "../src/lib/reciters.ts";
import { fetchWordTimings, MIN_MATCH, NEAREST, SOUND_FILE, WORD_SOURCES, WORDS_DIR, type SoundPoint } from "./recitation-words.ts";
import { RECITATIONS_DIR } from "./recitations.ts";

/** One step of the loudness curve, in ms; and the sound rate it is taken from. */
const STEP = 10;
const RATE = 8000;
/** How much of theirs is looked for (steps). */
const WINDOW = 500;
/** The places compared first are this far apart at most (ms). */
const SPREAD = 100_000;
/** What is halfway between two places is where they put it, to this (ms). */
const CLOSE = 40;

const HEADERS = { "User-Agent": "quran-sciences-app/0.1" };

async function range(url: string, from: number, to: number, attempt = 1): Promise<{ body: Buffer; size: number }> {
  try {
    const res = await fetch(url, { headers: { ...HEADERS, Range: `bytes=${from}-${to}` }, signal: AbortSignal.timeout(120_000) });
    if (res.status !== 206) throw new Error(`HTTP ${res.status}`);
    return { body: Buffer.from(await res.arrayBuffer()), size: Number(res.headers.get("content-range")!.split("/")[1]) };
  } catch (e) {
    if (attempt >= 5) throw new Error(`${url} ${from}: ${e}`);
    await new Promise((r) => setTimeout(r, 1500 * attempt));
    return range(url, from, to, attempt + 1);
  }
}

/** An mp3 of one bitrate: where its frames start, and how long each is, in bytes and in ms. */
interface Mp3 {
  url: string;
  first: number;
  size: number;
  frameBytes: number;
  frameMs: number;
  /** The second byte of every frame's header (the first is 0xff), but for its last bit, which may differ. */
  sync: number;
}
/** One whose bitrate varies, where a time is no place in the file: the loudness of all of it, by steps. */
interface Whole {
  all: number[];
}

const BITRATES: Record<number, number[]> = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};

async function openMp3(url: string): Promise<Mp3 | Whole> {
  let { body, size } = await range(url, 0, 8191);
  let at = 0;
  if (body.toString("latin1", 0, 3) === "ID3") {
    at = 10 + ((body[6] << 21) | (body[7] << 14) | (body[8] << 7) | body[9]);
    ({ body, size } = await range(url, at, at + 8191));
  }
  let i = 0;
  while (i < body.length - 4 && !(body[i] === 0xff && (body[i + 1] & 0xe6) === 0xe2)) i++;
  const v1 = (body[i + 1] & 0x18) === 0x18;
  const kbps = BITRATES[v1 ? 1 : 2][body[i + 2] >> 4];
  const rate = [44100, 48000, 32000][(body[i + 2] >> 2) & 3] / (v1 ? 1 : 2);
  const samples = v1 ? 1152 : 576;
  if (!kbps || !rate) throw new Error(`${url}: not an mp3`);
  if (body.toString("latin1", i, i + 200).includes("Xing")) return { all: byStep(await decode((await range(url, 0, size - 1)).body)) };
  const frameBytes = (kbps * 1000 * samples) / 8 / rate;
  // An Info frame, which holds no sound, is not played.
  const info = body.toString("latin1", i, i + 200).includes("Info") ? frameBytes : 0;
  return { url, first: at + i + info, size, frameBytes, frameMs: (samples * 1000) / rate, sync: body[i + 1] >> 1 };
}

const lengthMs = (m: Mp3 | Whole) => ("all" in m ? m.all.length * STEP : ((m.size - m.first) / m.frameBytes) * m.frameMs);

/** The loudness of a stretch of the file, by steps, from `from` (ms): what comes before the file is null. */
async function loudness(m: Mp3 | Whole, from: number, steps: number): Promise<number[] | null> {
  if (from < 0 || from + steps * STEP > lengthMs(m)) return null;
  if ("all" in m) return m.all.slice(Math.round(from / STEP), Math.round(from / STEP) + steps);
  const lead = 12; // frames decoded and dropped: the first ones lean on those before them
  const frame = Math.max(0, Math.floor(from / m.frameMs) - lead);
  const start = Math.floor(m.first + frame * m.frameBytes);
  const { body } = await range(m.url, start, Math.min(m.size, Math.ceil(start + ((steps * STEP) / m.frameMs + lead + 6) * m.frameBytes)) - 1);
  // The first whole frame in it: its header, and another a frame's length on, twice.
  const isFrame = (i: number) => body[i] === 0xff && body[i + 1] >> 1 === m.sync;
  const next = (i: number) => [Math.floor(i + m.frameBytes), Math.floor(i + m.frameBytes) + 1].find(isFrame);
  let i = 0;
  while (i < body.length && !(isFrame(i) && next(i) && next(next(i)!))) i++;
  if (i >= body.length) throw new Error(`${m.url}: no frame at ${start}`);
  const t0 = Math.round((start + i - m.first) / m.frameBytes) * m.frameMs;
  const sound = await decode(body.subarray(i));
  const heard = byStep(sound.subarray(Math.round(((from - t0) * RATE) / 1000)));
  return heard.length < steps ? null : heard.slice(0, steps);
}

function byStep(sound: Int16Array): number[] {
  const per = (RATE * STEP) / 1000;
  const out: number[] = [];
  for (let at = 0; at + per <= sound.length; at += per) {
    let sum = 0;
    for (let j = at; j < at + per; j++) sum += sound[j] ** 2;
    out.push(Math.log1p(Math.sqrt(sum / per)));
  }
  return out;
}

function decode(mp3: Buffer): Promise<Int16Array> {
  return new Promise((resolve, reject) => {
    const args = ["-v", "quiet", "-f", "mp3", "-i", "-", "-ac", "1", "-ar", String(RATE), "-f", "s16le", "-"];
    const p = spawn("ffmpeg", args, { stdio: ["pipe", "pipe", "ignore"] });
    const chunks: Buffer[] = [];
    p.stdout.on("data", (c: Buffer) => chunks.push(c));
    p.on("error", reject);
    p.stdin.on("error", () => {});
    p.on("close", () => {
      const all = Buffer.concat(chunks);
      resolve(new Int16Array(all.buffer.slice(all.byteOffset, all.byteOffset + (all.length & ~1))));
    });
    p.stdin.end(mp3);
  });
}

/** Where `part` lies best in `whole`: the step, and how well (their correlation, 1 at most). */
export function findIn(part: number[], whole: number[]): { at: number; match: number } {
  const n = part.length;
  const mean = part.reduce((a, b) => a + b, 0) / n;
  const a = part.map((x) => x - mean);
  const aa = Math.sqrt(a.reduce((s, x) => s + x * x, 0));
  let best = { at: 0, match: -1 };
  for (let o = 0; o + n <= whole.length; o++) {
    let sum = 0;
    let sq = 0;
    let ab = 0;
    for (let i = 0; i < n; i++) {
      const b = whole[o + i];
      sum += b;
      sq += b * b;
      ab += a[i] * b;
    }
    const match = ab / (aa * Math.sqrt(Math.max(sq - (sum * sum) / n, 1e-9)));
    if (match > best.match) best = { at: o, match };
  }
  return best;
}

async function measure(r: Recording, surah: number, ours: number[]): Promise<SoundPoint[]> {
  const source = WORD_SOURCES[r.id];
  const answer = await fetchWordTimings(source.read, surah);
  const theirs = await openMp3(answer.url);
  const mine = await openMp3(surahUrl(r, surah));
  const starts = answer.ayahs.map((a) => a.from);
  const from = starts[0];
  const end = Math.min(answer.ayahs.at(-1)!.to, lengthMs(theirs) - 200);
  const steps = Math.min(WINDOW, Math.floor((end - from) / STEP / 2));
  const half = (steps * STEP) / 2;

  /** Looks in ours for what is around `at` in theirs, moved by something from `least` to `most`. */
  const compare = async (at: number, least: number, most: number): Promise<SoundPoint | null> => {
    const part = await loudness(theirs, Math.round(at - half), steps);
    const start = Math.max(0, Math.round(at - half + least));
    const whole = await loudness(mine, start, Math.min(steps + Math.ceil((most - least) / STEP), Math.floor((lengthMs(mine) - start) / STEP) - 1));
    if (!part || !whole || whole.length < steps) return null;
    const { at: found, match } = findIn(part, whole);
    return match < MIN_MATCH ? null : [Math.round(at), Math.round(start + found * STEP + half), Math.round(match * 100) / 100];
  };

  const points: SoundPoint[] = [];
  const count = Math.max(2, Math.ceil((end - from) / SPREAD) + 1);
  for (let k = 0; k < count; k++) {
    const at = from + half + ((end - from - 2 * half) * k) / (count - 1);
    let i = starts.length - 1;
    while (i > 0 && starts[i] > at) i--;
    // About where the published times of its ayah put it; the first may start with the basmala, or after it.
    const near = i ? ours[i + 1] - starts[i] : starts.length > 1 ? ours[2] - starts[1] : 0;
    const p = (await compare(at, near - 3000, near + 3000)) ?? (await compare(at, near - 15_000, near + 15_000));
    if (p) points.push(p);
  }
  const between = async (a: SoundPoint, b: SoundPoint): Promise<void> => {
    if (b[0] - a[0] < NEAREST) return;
    const moved = [a[1] - a[0], b[1] - b[0]];
    for (const part of [0.5, 0.35, 0.65]) {
      const at = a[0] + (b[0] - a[0]) * part;
      const p = await compare(at, Math.min(...moved) - 500, Math.max(...moved) + 500);
      if (!p) continue;
      points.push(p);
      if (Math.abs(p[1] - p[0] - (moved[0] + (moved[1] - moved[0]) * part)) <= CLOSE) return;
      await between(a, p);
      return between(p, b);
    }
  };
  const first = [...points];
  await Promise.all(first.slice(1).map((b, k) => between(first[k], b)));
  return points.sort((a, b) => a[0] - b[0]);
}

if (import.meta.main) {
  const only = process.argv.slice(2);
  const all: Record<string, SoundPoint[][]> = existsSync(SOUND_FILE) ? JSON.parse(readFileSync(SOUND_FILE, "utf8")) : {};
  for (const r of RECORDINGS) {
    if (!WORD_SOURCES[r.id]?.otherCopy || (only.length && !only.includes(r.id))) continue;
    const times = JSON.parse(readFileSync(join(RECITATIONS_DIR, `${r.id}.json`), "utf8")) as RecitationTimes;
    const points: SoundPoint[][] = [];
    // The longest first, so that none is left running alone at the end.
    const surahs = times.map((t, i) => [i, t.at(-1)!]).sort((a, b) => b[1] - a[1]).map(([i]) => i);
    const worker = async () => {
      for (let s = surahs.shift(); s !== undefined; s = surahs.shift()) points[s] = await measure(r, s + 1, times[s]);
    };
    await Promise.all(Array.from({ length: 10 }, worker));
    all[r.id] = points;
    console.log(`${r.id}: ${points.flat().length} places`);
  }
  mkdirSync(WORDS_DIR, { recursive: true });
  // One surah per line.
  const body = Object.entries(all).map(([id, p]) => `${JSON.stringify(id)}: [\n${p.map((x) => JSON.stringify(x)).join(",\n")}\n]`);
  writeFileSync(SOUND_FILE, `{\n${body.join(",\n")}\n}\n`);
}
