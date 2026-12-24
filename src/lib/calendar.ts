// A daily reminder of the wird, for the reader's own calendar: a link that fills in Google Calendar's
// "new event" page, and an .ics file for the others. Both say what each day's wird is, if none is missed: a
// calendar cannot be told of a change. The file has an event for each day; Google's page makes only one, which
// repeats, so the days are listed in its notes. Times have no zone: the reminder is at that hour wherever the reader is.
import { addDays, daysBetween, endOf, isFinished, scheduleOf, wirdOf, type Khatma } from "./khatma.ts"; // relative, so node --test can load this module
import { arNum } from "./quran-text.ts";

const TITLE = "ورد اليوم";
const MINUTES = 15;

/** The first and the last day of the reminder, its time ("06:00"), and each day's wird. */
export interface Reminder {
  from: string;
  to: string;
  time: string;
  days: ReturnType<typeof scheduleOf>;
}
type Day = Reminder["days"][number];

export const isTime = (t: string | null): t is string => /^([01]\d|2[0-3]):[0-5]\d$/.test(t ?? "");
export const timeOf = (d: Date) => [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, "0")).join(":");

/** From today, if its wird is still to be read and the time has not passed, or from tomorrow; null if no day is left. */
export function reminderOf(k: Khatma, today: string, now: string, time: string): Reminder | null {
  const wird = wirdOf(k, today);
  if (!wird || isFinished(k)) return null;
  const from = wird.done || time <= now ? addDays(today, 1) : today;
  const to = endOf(k, today);
  return from > to ? null : { from, to, time, days: scheduleOf(k, today, from, to) };
}

const stamp = (d: Date) => d.toISOString().slice(0, 19).replace(/[-:]/g, "");
/** An event's start and end on a day. */
function whenOf(day: string, time: string) {
  const start = Date.parse(`${day}T${time}:00Z`);
  return { start: stamp(new Date(start)), end: stamp(new Date(start + MINUTES * 60_000)) };
}

/** «الجزء ٥ (ص ٨٢–١٠٢)», or the pages alone. */
function wirdText({ name, from, to }: Day): string {
  const pages = from === to ? arNum(from) : `${arNum(from)}–${arNum(to)}`;
  return name ? `${name} (ص ${pages})` : `${from === to ? "الصفحة" : "الصفحات"} ${pages}`;
}

const dateText = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("ar-EG", { day: "numeric", month: "long", timeZone: "UTC" });
/** The shortest a day can be told, in letters a link does not lengthen: «24/12: 82-102». */
const shortText = ({ day, from, to }: Day) => `${Number(day.slice(8))}/${Number(day.slice(5, 7))}: ${from}-${to}`;

/** How long the link may be: servers refuse those much over 8000 letters, and an Arabic letter takes six. */
const LINK_MAX = 7000;

/** Google's page, filled in: an event that repeats, by a count (an end date would need the reader's time zone). */
export function googleCalendarUrl(r: Reminder, url: string): string {
  const { start, end } = whenOf(r.from, r.time);
  const link = (notes: string[]) => {
    const recur = `RRULE:FREQ=DAILY;COUNT=${daysBetween(r.from, r.to) + 1}`;
    const query = new URLSearchParams({ action: "TEMPLATE", text: TITLE, dates: `${start}/${end}`, recur, details: [url, "", ...notes].join("\n") });
    return `https://calendar.google.com/calendar/render?${query}`;
  };
  const whole = link(r.days.map((d) => `${dateText(d.day)}: ${wirdText(d)}`));
  if (whole.length <= LINK_MAX) return whole;
  const lines = ["اليوم: الصفحات", ...r.days.map(shortText)];
  const short = link(lines);
  if (short.length <= LINK_MAX) return short;
  // The first days, as many as there is room for.
  const more = "والبقية في صفحة الختمة";
  let room = LINK_MAX - link([more]).length;
  const fit = lines.findIndex((l) => (room -= new URLSearchParams({ l: `${l}\n` }).toString().length - 2) < 0);
  return link([...lines.slice(0, fit), more]);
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

/**
 * An event for each day. `now` tells a calendar that this copy is later than one it already has: the UIDs are
 * the same, by the days' order, so it replaces it. The first has the one the reminder had when it was a single
 * event that repeated.
 */
export function calendarFile(r: Reminder, url: string, now: Date): string {
  const event = (d: Day, i: number) => {
    const { start, end } = whenOf(d.day, r.time);
    const title = `${TITLE}: ${wirdText(d)}`;
    return [
      "BEGIN:VEVENT",
      `UID:khatma-wird${i ? `-${i + 1}` : ""}@mathani`,
      `SEQUENCE:${Math.floor(now.getTime() / 1000)}`,
      `DTSTAMP:${stamp(now)}Z`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${escape(title)}`,
      `DESCRIPTION:${escape(`افتح ورد اليوم في مثاني:\n${url}`)}`,
      `URL:${url}`,
      "TRANSP:TRANSPARENT", // the reader is not shown as busy
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escape(title)}`,
      "TRIGGER:PT0S",
      "END:VALARM",
      "END:VEVENT",
    ];
  };
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mathani//Khatma//AR", ...r.days.flatMap(event), "END:VCALENDAR"].map((line) => `${fold(line)}\r\n`).join("");
}
