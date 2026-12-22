import { test } from "node:test";
import assert from "node:assert/strict";
import { pageHolds, type ReaderPage } from "./reader-page.ts";
import type { Place } from "./reciters.ts";

const at = (surah: number, ayah: number, riwaya = "hafs"): Place => ({ riwaya, surah, ayah });

test("pageHolds: from its first ayah to its last, a surah's basmala with its first ayah", () => {
  const page: ReaderPage = { page: 604, first: at(112, 1), last: at(114, 6) };
  assert.ok(pageHolds(page, at(112, 1)));
  assert.ok(pageHolds(page, at(112, 0)));
  assert.ok(pageHolds(page, at(113, 0)));
  assert.ok(pageHolds(page, at(114, 6)));
  assert.ok(!pageHolds(page, at(111, 5)));
  assert.ok(!pageHolds(page, at(112, 1, "warsh")));
  // The page before one that opens a surah does not hold its basmala.
  assert.ok(!pageHolds({ page: 603, first: at(109, 1), last: at(111, 5) }, at(112, 0)));
  // A page whose first words are al-Fatiha's unnumbered basmala.
  assert.ok(pageHolds({ page: 1, first: at(1, 0, "warsh"), last: at(1, 7, "warsh") }, at(1, 0, "warsh")));
});
