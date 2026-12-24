// The khatma: reading the mushaf through, some pages (a wird) each day. Kept on the device, like the
// bookmarks (prefs.ts). The arithmetic is pure: a day is passed in as "2026-03-01".
import { isPortion, portionName, portionsOf, type Portion } from "./khatma-portions.ts"; // relative, so node --test can load this module
import { RIWAYAT, readPref, writePref, type RiwayaKey } from "./prefs.ts";

export const KHATMA_KEY = "khatma";
const PAGES = 604; // in every riwaya's mushaf here

/**
 * How much a day: what is left, over the days left until `end` (the last one); or so many pages; or a
 * portion of the mushaf (of the riwaya's pages), the last of them on `end`.
 */
export type Plan = { end: string } | { pages: number } | InPortions;
export interface InPortions {
  end: string;
  portion: Portion;
  riwaya: RiwayaKey;
}

export interface Khatma {
  /** The first page of it. */
  start: number;
  /** The last page the reader said they have read (start - 1: none yet). */
  read: number;
  plan: Plan;
  /** The last day something was read, and `read` as it was when that day began: that day's wird stays the same as it is read. */
  day: string;
  before: number;
  /** When it last changed (ms): of two copies, the later is kept. */
  at: number;
}

export const DAYS_MAX = 1000;

export function dayOf(d: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
const numberOf = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
export const addDays = (day: string, n: number) => new Date((numberOf(day) + n) * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => numberOf(to) - numberOf(from);

/** The plan that ends in so many days, today included. */
export const planOfDays = (days: number, today: string) => ({ end: addDays(today, days - 1) });

export const newKhatma = (start: number, plan: Plan, today: string): Khatma => ({ start, read: start - 1, plan, day: today, before: start - 1, at: 0 });

/** A day's reading: its pages, and whether they have been read. Null when the mushaf had been finished before it. */
export interface Wird {
  from: number;
  to: number;
  done: boolean;
  /** In portions: what they are called. */
  name?: string;
}

/** What had been read as the day began. */
const beforeOf = (k: Khatma, today: string) => (k.day === today ? k.before : k.read);

/**
 * The first portion with something left to read. Not one with only its last page left, if the next starts on
 * that page and is to be read too: it is read with it.
 */
function firstLeft(parts: ReturnType<typeof portionsOf>, before: number, last: number) {
  const i = parts.findIndex((p) => p.to > before);
  return i < last && before + 1 === parts[i].to && parts[i + 1].from === parts[i].to ? i + 1 : i;
}

/** The plan of a portion a day from today on, for what is left after the page `read`. */
export function planOfPortions(portion: Portion, riwaya: RiwayaKey, read: number, today: string): InPortions {
  const parts = portionsOf(portion, riwaya);
  const left = read >= PAGES ? 1 : parts.length - firstLeft(parts, read, parts.length - 1);
  return { ...planOfDays(left, today), portion, riwaya };
}

/** Each day has its own portion, whatever has been read: those missed are read with it. */
function portionsDue(k: Khatma, { end, portion, riwaya }: InPortions, today: string): Wird {
  const before = beforeOf(k, today);
  const parts = portionsOf(portion, riwaya);
  const own = Math.max(0, parts.length - 1 - Math.max(0, daysBetween(today, end)));
  const { from, to } = parts[own];
  if (before >= to) return { from, to, done: true, name: portionName(portion, own) }; // read ahead
  const first = firstLeft(parts, before, own);
  // The page two portions share is read again from where the second starts.
  const start = first > 0 && before <= parts[first - 1].to ? parts[first].from : before + 1;
  return { from: Math.max(k.start, start), to, done: k.read >= to, name: portionName(portion, first, own) };
}

/**
 * The wird of a day. A day missed is not added to the next one: what is left is spread over the days that
 * are left; but in portions, the one missed is read with the next. After the last day, all of it is due.
 */
export function wirdOf(k: Khatma, today: string): Wird | null {
  const before = beforeOf(k, today);
  const left = PAGES - before;
  if (left <= 0) return null;
  if ("portion" in k.plan) return portionsDue(k, k.plan, today);
  const count = "pages" in k.plan ? k.plan.pages : Math.ceil(left / Math.max(1, daysBetween(today, k.plan.end) + 1));
  const to = Math.min(PAGES, before + count);
  return { from: before + 1, to, done: k.read >= to };
}

/** The day it is finished on, reading each day's wird from `today` on. */
export function endOf(k: Khatma, today: string): string {
  const wird = wirdOf(k, today);
  if (!wird) return today;
  if ("end" in k.plan) return k.plan.end < today ? today : k.plan.end;
  return addDays(today, Math.ceil((PAGES - (wird.from - 1)) / k.plan.pages) - 1);
}

/** The first page of a day's wird still to be read. */
export const nextPage = (k: Khatma, wird: Wird, today: string) => (k.read > beforeOf(k, today) ? Math.max(wird.from, k.read + 1) : wird.from);

/** The wird of each day from `from` to `to`, if every one of them, and today's, is read on its day. */
export function scheduleOf(k: Khatma, today: string, from: string, to: string): (Wird & { day: string })[] {
  const out: (Wird & { day: string })[] = [];
  for (let day = today; day <= to; day = addDays(day, 1)) {
    const wird = wirdOf(k, day);
    if (!wird) break;
    if (day >= from) out.push({ ...wird, day });
    k = readTo(k, Math.max(k.read, wird.to), day);
  }
  return out;
}

/** Having read up to a page (or, put right, only up to it). */
export function readTo(k: Khatma, page: number, today: string): Khatma {
  const read = Math.min(PAGES, Math.max(k.start - 1, page));
  const before = beforeOf(k, today);
  return { ...k, read, day: today, before: Math.min(before, read) };
}

/** Another plan from today on, for what is left. */
export const replan = (k: Khatma, plan: Plan, today: string): Khatma => ({ ...k, plan, day: today, before: k.read });

export const isFinished = (k: Khatma) => k.read >= PAGES;
/** How much of it has been read, from 0 to 1. */
export const progressOf = (k: Khatma) => (k.read - k.start + 1) / (PAGES - k.start + 1);

const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(numberOf(d));
const isPage = (n: unknown, least = 1): n is number => Number.isInteger(n) && (n as number) >= least && (n as number) <= PAGES;

function parsePlan(p: Partial<{ pages: number } & InPortions>): Plan | null {
  if ("pages" in p) return isPage(p.pages) ? { pages: p.pages } : null;
  if (!isDay(p.end)) return null;
  if (!("portion" in p)) return { end: p.end };
  const riwaya = RIWAYAT.find((r) => r.id === p.riwaya)?.id;
  return isPortion(p.portion) && riwaya ? { end: p.end, portion: p.portion, riwaya } : { end: p.end };
}

export function parseKhatma(raw: string | null): Khatma | null {
  try {
    const k = JSON.parse(raw ?? "null") as Khatma | null;
    if (!k || !isPage(k.start) || !isPage(k.read, k.start - 1) || !isPage(k.before, k.start - 1) || k.before > k.read) return null;
    if (!isDay(k.day) || typeof k.at !== "number" || !k.plan) return null;
    const plan = parsePlan(k.plan);
    return plan && { start: k.start, read: k.read, plan, day: k.day, before: k.before, at: k.at };
  } catch {
    return null;
  }
}

export const readKhatma = () => parseKhatma(readPref(KHATMA_KEY));

/** Saves it (null: ends it). What it returns puts back what was there. */
export function saveKhatma(k: Khatma | null): () => void {
  const was = readPref(KHATMA_KEY);
  writePref(KHATMA_KEY, JSON.stringify(k && { ...k, at: Date.now() }));
  return () => writePref(KHATMA_KEY, was ?? "null");
}
