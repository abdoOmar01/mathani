// Bookmarks and notes, kept on the device (localStorage, through prefs.ts so every view of them
// updates together). Pure parsing helpers are exported for tests.
import { KHATMA_KEY, parseKhatma, readKhatma, type Khatma } from "./khatma.ts";
import { readPref, writePref } from "./prefs.ts"; // relative, so node --test can load this module
import { ayahAnchor, tafsirHref } from "./quran-text.ts";

export const BOOKMARKS_KEY = "bookmarks";
export const NOTES_KEY = "ayah-notes";

/**
 * A saved place. `key` is "2:255" for an ayah or "p50" for a mushaf page (prefixed by the riwaya,
 * "warsh:2:66", for one in another riwaya's mushaf); `href` opens it in the
 * reader; `at` is when it was saved (ms).
 */
export interface Bookmark {
  key: string;
  href: string;
  label: string;
  at: number;
}

/** The reader's note on an ayah, keyed by "2:255" in the notes map. */
export interface Note {
  text: string;
  href: string;
  label: string;
  at: number;
}

const isPlace = (x: unknown): x is { href: string; label: string; at: number } => {
  const o = x as Record<string, unknown>;
  return (
    !!o &&
    typeof o.href === "string" &&
    o.href.startsWith("/") &&
    typeof o.label === "string" &&
    typeof o.at === "number"
  );
};
// An ayah or a page, in Hafs's mushaf or another riwaya's («warsh:2:66», its own ayah number; «warsh:p50»).
const KEY = /^(?:[a-z]{3,8}:)?(\d{1,3}:\d{1,3}|p\d{1,3})$/;

export function parseBookmarks(raw: string | null): Bookmark[] {
  try {
    const list = JSON.parse(raw ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.filter((b): b is Bookmark => isPlace(b) && typeof (b as Bookmark).key === "string" && KEY.test((b as Bookmark).key));
  } catch {
    return [];
  }
}

export function parseNotes(raw: string | null): Record<string, Note> {
  try {
    const map = JSON.parse(raw ?? "{}");
    if (!map || typeof map !== "object" || Array.isArray(map)) return {};
    return Object.fromEntries(
      Object.entries(map).filter(
        (e): e is [string, Note] => KEY.test(e[0]) && isPlace(e[1]) && typeof (e[1] as Note).text === "string",
      ),
    );
  } catch {
    return {};
  }
}

const readBookmarks = () => parseBookmarks(readPref(BOOKMARKS_KEY));
const readNotes = () => parseNotes(readPref(NOTES_KEY));

/** Saves the place, or removes it if it is saved; returns whether it is saved now. */
export function toggleBookmark(place: Omit<Bookmark, "at">): boolean {
  const list = readBookmarks();
  const saved = list.some((b) => b.key === place.key);
  const next = saved ? list.filter((b) => b.key !== place.key) : [{ ...place, at: Date.now() }, ...list];
  writePref(BOOKMARKS_KEY, JSON.stringify(next));
  return !saved;
}

/** Removes a place's bookmark and its note; what it returns puts them back. */
export function forget(key: string): () => void {
  const bookmark = readBookmarks().find((b) => b.key === key);
  const note = readNotes()[key];
  const put = (list: Bookmark[], notes: Record<string, Note>) => {
    if (bookmark) writePref(BOOKMARKS_KEY, JSON.stringify(list));
    if (note) writePref(NOTES_KEY, JSON.stringify(notes));
  };
  const without = () => {
    const notes = readNotes();
    delete notes[key];
    return [readBookmarks().filter((b) => b.key !== key), notes] as const;
  };
  put(...without());
  return () => {
    const [list, notes] = without();
    put(bookmark ? [bookmark, ...list].sort((a, b) => b.at - a.at) : list, note ? { ...notes, [key]: note } : notes);
  };
}

/** Saves the note on an ayah; an empty note is removed. */
export function setNote(key: string, place: { href: string; label: string }, text: string) {
  const notes = readNotes();
  if (text.trim()) notes[key] = { ...place, text, at: Date.now() };
  else delete notes[key];
  writePref(NOTES_KEY, JSON.stringify(notes));
}

/** One entry of the saved list: a bookmark, a note, or both for the same place. */
export interface SavedEntry {
  key: string;
  href: string;
  label: string;
  at: number;
  bookmarked: boolean;
  note?: string;
}

/** Bookmarks and notes merged by place, the most recently saved first. */
export function mergeSaved(bookmarks: Bookmark[], notes: Record<string, Note>): SavedEntry[] {
  const out = new Map<string, SavedEntry>();
  for (const b of bookmarks) out.set(b.key, { ...b, bookmarked: true });
  for (const [key, n] of Object.entries(notes)) {
    const b = out.get(key);
    out.set(key, b ? { ...b, note: n.text, at: Math.max(b.at, n.at) } : { key, href: n.href, label: n.label, at: n.at, bookmarked: false, note: n.text });
  }
  return [...out.values()].sort((a, b) => b.at - a.at);
}

/** The ayah's tafsir for an ayah key ("2:255" → /ayah/?s=2&a=255#tafsir); none for a mushaf page. */
export const tafsirHrefOf = (key: string) => {
  const m = /^(\d+):(\d+)$/.exec(key);
  return m ? tafsirHref(Number(m[1]), Number(m[2])) : undefined;
};

/** Where a saved ayah is marked in the reader: its mushaf, and its place there (data-anchor); none for a page. */
export function savedAnchor(key: string): { riwaya: string; anchor: string } | null {
  const m = /^(?:([a-z]+):)?(\d+):(\d+)$/.exec(key);
  return m && { riwaya: m[1] ?? "hafs", anchor: ayahAnchor(Number(m[2]), Number(m[3])) };
}

// ---------- backup file ----------

export interface Backup {
  app: "quran-sciences";
  version: 1;
  bookmarks: Bookmark[];
  notes: Record<string, Note>;
  /** The khatma being read; files from before there was one have none. */
  khatma?: Khatma;
}

export const exportSaved = (): Backup => ({ app: "quran-sciences", version: 1, bookmarks: readBookmarks(), notes: readNotes(), khatma: readKhatma() ?? undefined });

/**
 * Merges a backup into what is saved here: places in both keep the more recent copy, as does
 * the khatma. Returns how many bookmarks and notes the file held, and whether a khatma, or null if it is not a backup of this app.
 */
export function importSaved(json: string): { bookmarks: number; notes: number; khatma: boolean } | null {
  let data: Partial<Backup>;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  if (data?.app !== "quran-sciences") return null;
  const incoming = parseBookmarks(JSON.stringify(data.bookmarks ?? []));
  const incomingNotes = parseNotes(JSON.stringify(data.notes ?? {}));

  const byKey = new Map(readBookmarks().map((b) => [b.key, b]));
  for (const b of incoming) if ((byKey.get(b.key)?.at ?? -1) < b.at) byKey.set(b.key, b);
  writePref(BOOKMARKS_KEY, JSON.stringify([...byKey.values()].sort((a, b) => b.at - a.at)));

  const notes = readNotes();
  for (const [k, n] of Object.entries(incomingNotes)) if ((notes[k]?.at ?? -1) < n.at) notes[k] = n;
  writePref(NOTES_KEY, JSON.stringify(notes));

  const khatma = parseKhatma(JSON.stringify(data.khatma ?? null));
  if (khatma && khatma.at > (readKhatma()?.at ?? -1)) writePref(KHATMA_KEY, JSON.stringify(khatma));
  return { bookmarks: incoming.length, notes: Object.keys(incomingNotes).length, khatma: !!khatma };
}
