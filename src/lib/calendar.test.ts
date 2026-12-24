import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { calendarFile, googleCalendarUrl, isTime, reminderOf, timeOf } from "./calendar.ts";
import { newKhatma, planOfDays, planOfPortions, readTo, wirdOf } from "./khatma.ts";

const D = "2026-12-23";
const URL_ = "https://example.org/khatma/";
const k = newKhatma(1, planOfDays(30, D), D);
const juz = newKhatma(1, planOfPortions(2, "hafs", 0, D), D);

describe("the days of the reminder", () => {
  test("from today while its time is ahead, and to the khatma's last day", () => {
    const r = reminderOf(k, D, "05:59", "06:00")!;
    assert.deepEqual([r.from, r.to, r.time, r.days.length], [D, "2027-01-21", "06:00", 30]);
  });
  test("from tomorrow once the time has come, or the wird has been read", () => {
    assert.equal(reminderOf(k, D, "06:00", "06:00")!.from, "2026-12-24");
    assert.equal(reminderOf(readTo(k, wirdOf(k, D)!.to, D), D, "05:00", "06:00")!.from, "2026-12-24");
  });
  test("of so many pages a day, to the day they run out", () => {
    assert.equal(reminderOf(newKhatma(1, { pages: 20 }, D), D, "05:00", "06:00")!.to, "2027-01-22");
  });
  test("none with no day left: the last day's time has passed, or it is finished", () => {
    const last = newKhatma(1, planOfDays(1, D), D);
    assert.ok(reminderOf(last, D, "05:00", "06:00"));
    assert.equal(reminderOf(last, D, "07:00", "06:00"), null);
    assert.equal(reminderOf(readTo(k, 604, D), D, "05:00", "06:00"), null);
  });
});

test("times", () => {
  assert.equal(timeOf(new Date(2026, 0, 5, 4, 7)), "04:07");
  assert.ok(isTime("23:59") && isTime("00:00"));
  for (const bad of [null, "", "24:00", "6:00", "06:60"]) assert.ok(!isTime(bad), String(bad));
});

describe("Google's page, filled in", () => {
  const at = (r: Parameters<typeof googleCalendarUrl>[0]) => new URL(googleCalendarUrl(r, URL_)).searchParams;
  test("every day of it, over midnight too", () => {
    const url = new URL(googleCalendarUrl({ from: "2026-12-31", to: "2027-01-02", time: "23:50", days: [] }, URL_));
    assert.equal(url.origin + url.pathname, "https://calendar.google.com/calendar/render");
    assert.equal(url.searchParams.get("dates"), "20261231T235000/20270101T000500");
    assert.equal(url.searchParams.get("recur"), "RRULE:FREQ=DAILY;COUNT=3");
  });
  test("its notes say what each day's wird is", () => {
    const lines = at(reminderOf(juz, D, "05:00", "06:00")!).get("details")!.split("\n");
    assert.equal(lines[0], URL_);
    assert.equal(lines.length, 32);
    assert.equal(lines[2], "٢٣ ديسمبر: الجزء ١ (ص ١–٢١)");
    assert.equal(lines.at(-1), "٢١ يناير: الجزء ٣٠ (ص ٥٨٢–٦٠٤)");
  });
  test("a long khatma's are shorter, or cut, for the link to be opened", () => {
    for (const [days, all] of [[60, true], [200, true], [1000, false]] as const) {
      const r = reminderOf(newKhatma(1, planOfDays(days, D), D), D, "05:00", "06:00")!;
      const length = googleCalendarUrl(r, URL_).length;
      assert.ok(length <= 7000 && (all || length > 6800), `${days}: ${length}`);
      const lines = at(r).get("details")!.split("\n");
      assert.equal(lines.at(-1) === "والبقية في صفحة الختمة", !all, String(days));
      if (all) assert.equal(lines.filter((l) => /\d|[٠-٩]/.test(l)).length, r.days.length);
    }
  });
});

describe("the file", () => {
  const long = `${URL_}?${"x".repeat(90)}`;
  const file = calendarFile(reminderOf(juz, D, "05:00", "06:00")!, long, new Date("2026-12-23T04:00:00Z"));
  const whole = file.replaceAll("\r\n ", "");
  const all = (name: string) => [...whole.matchAll(new RegExp(`\r\n${name}:(.*)(?=\r\n)`, "g"))].map((m) => m[1]);
  test("has an event for each day, at an hour of no zone, that says its wird", () => {
    assert.equal(all("BEGIN").filter((b) => b === "VEVENT").length, 30);
    assert.deepEqual([all("DTSTART")[0], all("DTEND")[0], all("DTSTAMP")[0]], ["20261223T060000", "20261223T061500", "20261223T040000Z"]);
    assert.equal(all("DTSTART").at(-1), "20270121T060000");
    assert.equal(all("SUMMARY")[4], "ورد اليوم: الجزء ٥ (ص ٨٢–١٠١)");
    assert.ok(!whole.includes("RRULE"));
  });
  test("each has its own UID, the same another time; the first, that of the one that repeated", () => {
    assert.equal(new Set(all("UID")).size, 30);
    assert.deepEqual(all("UID").slice(0, 2), ["khatma-wird@mathani", "khatma-wird-2@mathani"]);
  });
  test("has lines of 75 bytes at most, whole letters in each, and is itself again unfolded", () => {
    assert.ok(file.endsWith("END:VCALENDAR\r\n"));
    assert.ok(!/[^\r]\n/.test(file));
    const bytes = Buffer.from(file).toString("latin1").split("\r\n");
    assert.ok(bytes.every((l) => l.length <= 75));
    assert.ok(bytes.every((l) => !Buffer.from(l, "latin1").toString("utf8").includes("\ufffd")));
    assert.ok(whole.includes(`\r\nDESCRIPTION:افتح ورد اليوم في مثاني:\\n${long}\r\n`));
  });
});
