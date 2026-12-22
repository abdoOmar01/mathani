// The reciters the reader can listen to, and where each recording is. All are murattal, streamed
// from the site that publishes them: nothing is hosted here, and nothing is in the offline download.
//
// A recording is one of two kinds:
// - `surah`: a file per surah (mp3quran.net), with the time each ayah starts. The times are fetched
//   once by pipeline/recitations.ts, committed in pipeline/sources/recitations/ and served as
//   /data/audio/<id>.json (RecitationTimes). It plays without a break from ayah to ayah.
// - `ayah`: a file per ayah (everyayah.com), and one for the basmala before a surah (SSS000.mp3).
//
// Ayah numbers are the riwaya's own (Warsh counts 6214), as the riwaya reader shows them.

export const RECITERS = [
  { id: "husary", name: "محمود خليل الحصري" },
  { id: "abdulbasit", name: "عبد الباسط عبد الصمد" },
  { id: "banna", name: "محمود علي البنا" },
  { id: "minshawi", name: "محمد صديق المنشاوي" },
] as const;
export type ReciterId = (typeof RECITERS)[number]["id"];
export const isReciter = (r: unknown): r is ReciterId => RECITERS.some((x) => x.id === r);
export const reciterName = (id: ReciterId) => RECITERS.find((r) => r.id === id)!.name;

export interface Recording {
  id: string;
  reciter: ReciterId;
  riwaya: string; // a RiwayaKey (src/lib/prefs.ts)
  kind: "surah" | "ayah";
  base: string; // the files' folder
  /** Its number in mp3quran's timing API (kind `surah`). */
  read?: number;
}

const MP3QURAN = "https://cdn.mp3quran.net/audio";
export const RECORDINGS: Recording[] = [
  { id: "husary-hafs", reciter: "husary", riwaya: "hafs", kind: "surah", base: `${MP3QURAN}/mahmoud-husary/r1`, read: 118 },
  { id: "husary-warsh", reciter: "husary", riwaya: "warsh", kind: "surah", base: `${MP3QURAN}/mahmoud-husary/r3`, read: 120 },
  { id: "husary-qalun", reciter: "husary", riwaya: "qalun", kind: "surah", base: `${MP3QURAN}/mahmoud-husary/r5`, read: 270 },
  { id: "husary-duri", reciter: "husary", riwaya: "duri", kind: "surah", base: `${MP3QURAN}/mahmoud-husary/r4`, read: 269 },
  // mp3quran's copy of this one is 32 kbps; everyayah's is 192.
  { id: "abdulbasit-hafs", reciter: "abdulbasit", riwaya: "hafs", kind: "ayah", base: "https://everyayah.com/data/Abdul_Basit_Murattal_192kbps" },
  // everyayah's copy is clearer, but numbers some ayahs wrongly (surahs 26 and 67; 67:31 is missing).
  { id: "abdulbasit-warsh", reciter: "abdulbasit", riwaya: "warsh", kind: "surah", base: `${MP3QURAN}/abdulbasit-abdulsamad/r2`, read: 52 },
  { id: "banna-hafs", reciter: "banna", riwaya: "hafs", kind: "surah", base: `${MP3QURAN}/mahmoud-banna/r1`, read: 121 },
  { id: "minshawi-hafs", reciter: "minshawi", riwaya: "hafs", kind: "surah", base: `${MP3QURAN}/muhammad-minshawi/r1`, read: 112 },
];

/** The reciters who recorded a riwaya, in order; none for al-Bazzi, Qunbul, al-Susi and Shu'ba. */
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
export const surahUrl = (r: Recording, surah: number) => `${r.base}/${three(surah)}.mp3`;
/** Ayah 0 is the basmala before the surah. */
export const ayahUrl = (r: Recording, surah: number, ayah: number) => `${r.base}/${three(surah)}${three(ayah)}.mp3`;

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
