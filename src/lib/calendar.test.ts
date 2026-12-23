import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { calendarFile, googleCalendarUrl, isTime, reminderOf, timeOf } from "./calendar.ts";
import { newKhatma, planOfDays, readTo, wirdOf } from "./khatma.ts";

const D = "2026-12-23";
const URL_ = "https://example.org/khatma/";
const k = newKhatma(1, planOfDays(30, D), D);

describe("the days of the reminder", () => {
  test("from today while its time is ahead, and to the khatma's last day", () => {
    assert.deepEqual(reminderOf(k, D, "05:59", "06:00"), { from: D, to: "2027-01-21", time: "06:00" });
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

test("Google's page, filled in: every day of it, over midnight too", () => {
  const url = new URL(googleCalendarUrl({ from: "2026-12-31", to: "2027-01-02", time: "23:50" }, URL_));
  assert.equal(url.origin + url.pathname, "https://calendar.google.com/calendar/render");
  assert.equal(url.searchParams.get("dates"), "20261231T235000/20270101T000500");
  assert.equal(url.searchParams.get("recur"), "RRULE:FREQ=DAILY;COUNT=3");
  assert.equal(url.searchParams.get("details"), URL_);
});

describe("the file", () => {
  const file = calendarFile({ from: D, to: "2027-01-21", time: "06:00" }, `${URL_}?${"x".repeat(90)}`, new Date("2026-12-23T04:00:00Z"));
  test("has the event's days, at an hour of no zone", () => {
    for (const line of ["DTSTART:20261223T060000", "DTEND:20261223T061500", "RRULE:FREQ=DAILY;COUNT=30", "DTSTAMP:20261223T040000Z", "SUMMARY:ورد اليوم"]) {
      assert.ok(file.includes(`\r\n${line}\r\n`), line);
    }
  });
  test("has lines of 75 bytes at most, whole letters in each, and is itself again unfolded", () => {
    assert.ok(file.endsWith("END:VCALENDAR\r\n"));
    assert.ok(!/[^\r]\n/.test(file));
    const bytes = Buffer.from(file).toString("latin1").split("\r\n");
    assert.ok(bytes.every((l) => l.length <= 75));
    assert.ok(bytes.every((l) => !Buffer.from(l, "latin1").toString("utf8").includes("\ufffd")));
    const whole = file.replaceAll("\r\n ", "");
    assert.ok(whole.includes(`\r\nDESCRIPTION:افتح ورد اليوم في مثاني:\\n${URL_}?${"x".repeat(90)}\r\n`));
  });
});
