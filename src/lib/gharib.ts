// غريب words in the Quran text (Settings.gharib): which words of an ayah are explained, and the
// meanings a page carries for GharibPopup. Pure helpers, shared by the reader (server-rendered) and
// the ayah page (client-rendered).

/** An explained word or phrase: "surah:ayah:seq" (seq: its order among the ayah's entries, from 1). */
export const gharibKey = (surah: number, ayah: number, seq: number) => `${surah}:${ayah}:${seq}`;

export function parseGharibKey(key: string): { surah: number; ayah: number } | null {
  const m = /^(\d+):(\d+):\d+$/.exec(key);
  return m ? { surah: Number(m[1]), ayah: Number(m[2]) } : null;
}

/** The entries a page shows in its popup, by key: the words as the ayah writes them, and the meaning. */
export type GharibPopupData = Record<string, [words: string, meaning: string]>;

/**
 * For each word index of an ayah, the keys of the entries it belongs to (space-separated, as the
 * word's data-gh): a word can be in two, e.g. 41:41 «بِٱلذِّكْرِ» alone and in its phrase. Entries
 * not located in the ayah (from < 0) mark no word.
 */
export function gharibWordKeys(entries: { key: string; from: number; to: number }[]): Record<number, string> {
  const out: Record<number, string> = {};
  for (const { key, from, to } of entries) {
    if (from < 0 || to < from) continue;
    for (let w = from; w <= to; w++) out[w] = out[w] ? `${out[w]} ${key}` : key;
  }
  return out;
}

/** Whether two words side by side, by their data-gh, are explained together: one line then goes under both. */
export const samePhrase = (a: string | undefined, b: string | undefined) => !!a && !!b && a.split(" ").some((key) => b.split(" ").includes(key));
