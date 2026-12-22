import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { RECORDINGS, opensWithBasmala, type RecitationTimes } from "../src/lib/reciters.ts";
import { RECITATIONS_DIR, fromQuranCom, surahTimes, type Timing } from "./recitations.ts";

const entry = (ayah: number, start_time: number, end_time: number): Timing => ({ ayah, start_time, end_time });

test("surahTimes: the opening, each ayah's start, and the end", () => {
  const api = [entry(0, 0, 4000), entry(1, 5000, 9000), entry(2, 9500, 20000)];
  assert.deepEqual(surahTimes(api, "hafs", 2, 2), [0, 5000, 9500, 20000]);
  // al-Tawba and Hafs's al-Fatiha start at their first ayah, past the isti'adha.
  assert.deepEqual(surahTimes(api, "hafs", 9, 2), [5000, 5000, 9500, 20000]);
  assert.deepEqual(surahTimes(api, "hafs", 1, 2), [5000, 5000, 9500, 20000]);
  assert.deepEqual(surahTimes(api, "warsh", 1, 2), [0, 5000, 9500, 20000]);
});

test("surahTimes: refuses another count, a missing ayah and times out of order", () => {
  assert.throws(() => surahTimes([entry(1, 0, 5)], "hafs", 2, 2), /expected 2/);
  assert.throws(() => surahTimes([entry(1, 0, 5), entry(3, 5, 9)], "hafs", 2, 2), /expected 2/);
  assert.throws(() => surahTimes([entry(1, 50, 60), entry(2, 40, 90)], "hafs", 2, 2), /order/);
});

test("fromQuranCom: its timings as entries", () => {
  const verse_timings = [
    { verse_key: "112:1", timestamp_from: 0, timestamp_to: 3170 },
    { verse_key: "112:2", timestamp_from: 3170, timestamp_to: 6020 },
  ];
  assert.deepEqual(surahTimes(fromQuranCom({ audio_files: [{ verse_timings }] }), "hafs", 112, 2), [0, 0, 3170, 6020]);
});

test("the committed times: 114 surahs in order, as many ayahs as the riwaya counts", () => {
  const TOTAL: Record<string, number> = { hafs: 6236, warsh: 6214, qalun: 6214, duri: 6217 };
  for (const r of RECORDINGS) {
    const all = JSON.parse(readFileSync(join(RECITATIONS_DIR, `${r.id}.json`), "utf8")) as RecitationTimes;
    assert.equal(all.length, 114, r.id);
    assert.equal(all.reduce((n, t) => n + t.length - 2, 0), TOTAL[r.riwaya], r.id);
    all.forEach((t, i) => {
      assert.ok(t.every((x, k) => k < 2 || x > t[k - 1]), `${r.id} ${i + 1}: in order`);
      assert.equal(t[0], opensWithBasmala(r.riwaya, i + 1) ? 0 : t[1], `${r.id} ${i + 1}: opening`);
    });
  }
});
