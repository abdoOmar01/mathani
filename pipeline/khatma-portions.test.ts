import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { portionsOf } from "../src/lib/khatma-portions.ts";
import { RIWAYAT } from "../src/lib/prefs.ts";
import { HAFS_FILE, divisionsOf, readMushaf, riwayaPath } from "./riwayat.ts";

const have = RIWAYAT.every((r) => existsSync(riwayaPath(r.id)));

test("the khatma's portions start where the mushafs' hizbs and surahs do", { skip: !have && "data/raw/riwayat not downloaded" }, () => {
  const hafs = readMushaf(HAFS_FILE.key);
  for (const { id } of RIWAYAT) {
    const m = readMushaf(id);
    const pages = m.page_starts!;
    /** From the words each begins with: its first page, and the last (the next may start within it). */
    const spans = (starts: number[]) =>
      starts.map((p, i) => ({
        from: pages.findLastIndex((s) => s <= p) + 1,
        to: i + 1 < starts.length ? pages.findLastIndex((s) => s < starts[i + 1]) + 1 : 604,
      }));
    assert.deepEqual(portionsOf(1, id), spans(divisionsOf(m, hafs).hizb), id);
    assert.deepEqual(portionsOf(2, id), spans(divisionsOf(m, hafs).juz), id);
    assert.deepEqual(portionsOf("seventh", id), spans([1, 5, 10, 17, 26, 37, 50].map((s) => m.surah_starts[s - 1])), id);
  }
});
