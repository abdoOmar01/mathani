// A daily reminder of the wird, for the reader's own calendar: a link that fills in Google Calendar's
// "new event" page, and an .ics file for the others. It names no pages: they change when a day is missed,
// and a calendar cannot be told so. Times have no zone: the reminder is at that hour wherever the reader is.
import { addDays, daysBetween, endOf, isFinished, wirdOf, type Khatma } from "./khatma.ts"; // relative, so node --test can load this module

const TITLE = "ورد اليوم";
const MINUTES = 15;

/** The first and the last day of the reminder, and its time ("06:00"). */
export interface Reminder {
  from: string;
  to: string;
  time: string;
}

export const isTime = (t: string | null): t is string => /^([01]\d|2[0-3]):[0-5]\d$/.test(t ?? "");
export const timeOf = (d: Date) => [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, "0")).join(":");

/** From today, if its wird is still to be read and the time has not passed, or from tomorrow; null if no day is left. */
export function reminderOf(k: Khatma, today: string, now: string, time: string): Reminder | null {
  const wird = wirdOf(k, today);
  if (!wird || isFinished(k)) return null;
  const from = wird.done || time <= now ? addDays(today, 1) : today;
  const to = endOf(k, today);
  return from > to ? null : { from, to, time };
}

const stamp = (d: Date) => d.toISOString().slice(0, 19).replace(/[-:]/g, "");
/** The first day's start and end, and the repeat. By a count: an end date would need the reader's time zone. */
function whenOf(r: Reminder) {
  const start = Date.parse(`${r.from}T${r.time}:00Z`);
  return {
    start: stamp(new Date(start)),
    end: stamp(new Date(start + MINUTES * 60_000)),
    rule: `FREQ=DAILY;COUNT=${daysBetween(r.from, r.to) + 1}`,
  };
}

export function googleCalendarUrl(r: Reminder, url: string): string {
  const { start, end, rule } = whenOf(r);
  const query = new URLSearchParams({ action: "TEMPLATE", text: TITLE, dates: `${start}/${end}`, recur: `RRULE:${rule}`, details: url });
  return `https://calendar.google.com/calendar/render?${query}`;
}

/** A line in the 75 bytes the format allows, going on in the next after a space; no letter is cut in two. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  let out = "";
  let size = 0;
  for (const c of line) {
    const bytes = encoder.encode(c).length;
    if (size + bytes > 75) {
      out += "\r\n ";
      size = 1;
    }
    out += c;
    size += bytes;
  }
  return out;
}
const escape = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");

/** `now` tells a calendar that this copy is later than one it already has: its UID is the same, so it replaces it. */
export function calendarFile(r: Reminder, url: string, now: Date): string {
  const { start, end, rule } = whenOf(r);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mathani//Khatma//AR",
    "BEGIN:VEVENT",
    "UID:khatma-wird@mathani",
    `SEQUENCE:${Math.floor(now.getTime() / 1000)}`,
    `DTSTAMP:${stamp(now)}Z`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `RRULE:${rule}`,
    `SUMMARY:${escape(TITLE)}`,
    `DESCRIPTION:${escape(`افتح ورد اليوم في مثاني:\n${url}`)}`,
    `URL:${url}`,
    "TRANSP:TRANSPARENT", // the reader is not shown as busy
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escape(TITLE)}`,
    "TRIGGER:PT0S",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .map((line) => `${fold(line)}\r\n`)
    .join("");
}
