// The khatma: reading the mushaf through, some pages (a wird) each day. Kept on the device, like the
// bookmarks (prefs.ts). The arithmetic is pure: a day is passed in as "2026-03-01".
import { readPref, writePref } from "./prefs.ts"; // relative, so node --test can load this module

export const KHATMA_KEY = "khatma";
const PAGES = 604; // in every riwaya's mushaf here

/** How much a day: what is left, over the days left until `end` (the last one); or so many pages. */
export type Plan = { end: string } | { pages: number };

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
export const planOfDays = (days: number, today: string): Plan => ({ end: addDays(today, days - 1) });

export const newKhatma = (start: number, plan: Plan, today: string): Khatma => ({ start, read: start - 1, plan, day: today, before: start - 1, at: 0 });

/** A day's reading: its pages, and whether they have been read. Null when the mushaf had been finished before it. */
export interface Wird {
  from: number;
  to: number;
  done: boolean;
}

/**
 * The wird of a day. A day missed is not added to the next one: what is left is spread over the days that
 * are left. After the last day, all of it is due.
 */
export function wirdOf(k: Khatma, today: string): Wird | null {
  const before = k.day === today ? k.before : k.read;
  const left = PAGES - before;
  if (left <= 0) return null;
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

/** Having read up to a page (or, put right, only up to it). */
export function readTo(k: Khatma, page: number, today: string): Khatma {
  const read = Math.min(PAGES, Math.max(k.start - 1, page));
  const before = k.day === today ? k.before : k.read;
  return { ...k, read, day: today, before: Math.min(before, read) };
}

/** Another plan from today on, for what is left. */
export const replan = (k: Khatma, plan: Plan, today: string): Khatma => ({ ...k, plan, day: today, before: k.read });

export const isFinished = (k: Khatma) => k.read >= PAGES;
/** How much of it has been read, from 0 to 1. */
export const progressOf = (k: Khatma) => (k.read - k.start + 1) / (PAGES - k.start + 1);

const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(numberOf(d));
const isPage = (n: unknown, least = 1): n is number => Number.isInteger(n) && (n as number) >= least && (n as number) <= PAGES;

export function parseKhatma(raw: string | null): Khatma | null {
  try {
    const k = JSON.parse(raw ?? "null") as Khatma | null;
    if (!k || !isPage(k.start) || !isPage(k.read, k.start - 1) || !isPage(k.before, k.start - 1) || k.before > k.read) return null;
    if (!isDay(k.day) || typeof k.at !== "number" || !k.plan) return null;
    const plan: Plan | null = "pages" in k.plan ? (isPage(k.plan.pages) ? { pages: k.plan.pages } : null) : isDay(k.plan.end) ? { end: k.plan.end } : null;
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
