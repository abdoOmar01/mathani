// What two devices keep in step: the khatma, the place last read, the bookmarks and the notes. Each is one entry of a map, with
// the time it was last changed, and of two copies of an entry the later one stands. Copies can therefore
// be merged in any order and any number of times, and one overwritten by another device is put back at the
// next sync, from the copy each device keeps (sync.ts). Pure: tested on its own.
import { parseKhatma, type Khatma } from "./khatma.ts"; // relative, so node --test can load this module
import { parseLastRead, type LastRead } from "./prefs.ts";
import { parseBookmarks, parseNotes, type Bookmark, type Note } from "./saved.ts";

/** What is saved on a device. */
export interface Saved {
  khatma: Khatma | null;
  place: LastRead | null;
  bookmarks: Bookmark[];
  notes: Record<string, Note>;
}

/** An entry: what it is, or null once it has been removed; and when that was so (ms). */
export interface Entry {
  t: number;
  v: Khatma | LastRead | Bookmark | Note | null;
}
/** By "k" (the khatma), "r" (the place last read), "b:2:255" (a bookmark) or "n:2:255" (a note). */
export type Entries = Record<string, Entry>;

/** 2: a khatma's plan may have portions. A version that does not know them would write it back without. */
export const FORMAT = 2;
export interface SyncFile {
  app: "quran-sciences-sync";
  version: number;
  entries: Entries;
}
export const fileOf = (entries: Entries): SyncFile => ({ app: "quran-sciences-sync", version: FORMAT, entries });

/** How long a removal is remembered: a device not opened for longer brings back what was removed. */
const REMOVED_MS = 365 * 24 * 60 * 60 * 1000;

function valuesOf(saved: Saved): Map<string, NonNullable<Entry["v"]>> {
  const out = new Map<string, NonNullable<Entry["v"]>>();
  if (saved.khatma) out.set("k", saved.khatma);
  if (saved.place) out.set("r", saved.place);
  for (const b of saved.bookmarks) out.set(`b:${b.key}`, b);
  for (const [key, n] of Object.entries(saved.notes)) out.set(`n:${key}`, n);
  return out;
}

export function savedOf(entries: Entries): Saved {
  const saved: Saved = { khatma: null, place: null, bookmarks: [], notes: {} };
  for (const [id, { v }] of Object.entries(entries)) {
    if (!v) continue;
    if (id === "k") saved.khatma = v as Khatma;
    else if (id === "r") saved.place = v as LastRead;
    else if (id.startsWith("b:")) saved.bookmarks.push(v as Bookmark);
    else saved.notes[id.slice(2)] = v as Note;
  }
  saved.bookmarks.sort((a, b) => b.at - a.at || (a.key < b.key ? -1 : 1));
  return saved;
}

/** One text for one value, whatever the order its fields were written in. */
const textOf = (v: unknown): string =>
  JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const same = (a: unknown, b: unknown) => a === b || textOf(a) === textOf(b);

/**
 * The entries of this device: those it knew (null: it has never synced), and what has been changed on it
 * since, as of now. A change is always later than what it changed, even if that came from a device whose
 * clock is ahead. What was there before the first sync keeps its own time, and so does the place last read,
 * which is never removed.
 */
export function noteChanges(known: Entries | null, saved: Saved, now: number): Entries {
  const out: Entries = { ...known };
  const values = valuesOf(saved);
  const later = (id: string) => Math.max(now, (known?.[id]?.t ?? 0) + 1);
  for (const [id, v] of values) {
    if (same(known?.[id]?.v ?? null, v)) continue;
    const own = !known || (id === "r" && !known.r);
    out[id] = { t: own ? v.at : later(id), v };
  }
  for (const [id, e] of Object.entries(known ?? {})) if (e.v && id !== "r" && !values.has(id)) out[id] = { t: later(id), v: null };
  return out;
}

/** Of two entries of one time, both devices must choose the same: the one not removed, then by its text. */
const wins = (a: Entry, b: Entry) => a.t > b.t || (a.t === b.t && !!a.v && (!b.v || textOf(a.v) > textOf(b.v)));

export function merge(a: Entries, b: Entries): Entries {
  const out: Entries = { ...a };
  for (const [id, e] of Object.entries(b)) if (!Object.hasOwn(out, id) || wins(e, out[id])) out[id] = e;
  return out;
}

export const forgetRemoved = (entries: Entries, now: number): Entries =>
  Object.fromEntries(Object.entries(entries).filter(([, e]) => e.v || e.t > now - REMOVED_MS));

export const sameEntries = (a: Entries, b: Entries) => same(a, b);

/** The entries that are what they say they are, of what was read from storage or from Drive. */
export function parseEntries(raw: unknown): Entries {
  const out: Entries = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [id, e] of Object.entries(raw as Record<string, Partial<Entry> | null>)) {
    if (!e || typeof e.t !== "number" || !Number.isFinite(e.t)) continue;
    const key = id.slice(2);
    let v: Entry["v"] | undefined;
    if (id !== "k" && id !== "r" && !/^[bn]:/.test(id)) continue;
    if (e.v === null) v = null;
    else if (id === "k") v = parseKhatma(JSON.stringify(e.v ?? null)) ?? undefined;
    else if (id === "r") v = parseLastRead(JSON.stringify(e.v ?? null)) ?? undefined;
    else if (id.startsWith("b:")) v = parseBookmarks(JSON.stringify([e.v])).find((b) => b.key === key);
    else v = parseNotes(JSON.stringify({ [key]: e.v }))[key];
    if (v !== undefined) out[id] = { t: e.t, v };
  }
  return out;
}

/**
 * The entries of a file: "newer" if a later version of the app wrote it, which this one would spoil by
 * writing over it; "bad" if it is not such a file.
 */
export function parseFile(text: string): Entries | "newer" | "bad" {
  try {
    const f = JSON.parse(text) as Partial<SyncFile> | null;
    if (f?.app !== "quran-sciences-sync" || typeof f.version !== "number" || !f.entries || typeof f.entries !== "object") return "bad";
    return f.version > FORMAT ? "newer" : parseEntries(f.entries);
  } catch {
    return "bad";
  }
}
