import { test } from "node:test";
import assert from "node:assert/strict";
import { RIWAYAT, parseSettings } from "./prefs.ts";
import { RECITERS, RECORDINGS, ayahAt, ayahUrl, hasAudio, opensWithBasmala, parsePlayKey, playKey, recitersOf, recordingFor, surahUrl } from "./reciters.ts";

test("recordings: known reciters and riwayat, one of each at most, a timing number where needed", () => {
  for (const r of RECORDINGS) {
    assert.ok(RECITERS.some((x) => x.id === r.reciter), r.id);
    assert.ok(RIWAYAT.some((x) => x.id === r.riwaya), r.id);
    assert.equal(r.id, `${r.reciter}-${r.riwaya}`);
    assert.equal(r.kind === "surah", r.read !== undefined, r.id);
  }
  assert.equal(new Set(RECORDINGS.map((r) => r.id)).size, RECORDINGS.length);
  assert.equal(recitersOf("hafs").length, RECITERS.length); // every reciter in Hafs
});

test("recordingFor: the chosen reciter, or who recorded the riwaya, or none", () => {
  assert.equal(recordingFor("minshawi", "hafs")?.id, "minshawi-hafs");
  assert.equal(recordingFor("abdulbasit", "warsh")?.id, "abdulbasit-warsh");
  assert.equal(recordingFor("minshawi", "warsh")?.id, "husary-warsh");
  assert.equal(recordingFor("banna", "duri")?.id, "husary-duri");
  for (const r of ["bazzi", "qunbul", "susi", "shubah"]) {
    assert.equal(recordingFor("husary", r), null);
    assert.equal(hasAudio(r), false);
  }
});

test("file addresses", () => {
  assert.equal(surahUrl(recordingFor("husary", "hafs")!, 2), "https://cdn.mp3quran.net/audio/mahmoud-husary/r1/002.mp3");
  assert.equal(ayahUrl(recordingFor("abdulbasit", "hafs")!, 2, 0), "https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/002000.mp3");
});

test("opensWithBasmala: not al-Tawba, nor al-Fatiha where it is the first ayah", () => {
  assert.equal(opensWithBasmala("hafs", 1), false);
  assert.equal(opensWithBasmala("warsh", 1), true);
  assert.equal(opensWithBasmala("hafs", 9), false);
  assert.equal(opensWithBasmala("warsh", 9), false);
  assert.equal(opensWithBasmala("hafs", 2), true);
});

test("ayahAt: the last ayah that has started", () => {
  const times = [0, 5000, 9000, 20000];
  assert.deepEqual([0, 4999, 5000, 8999, 9000, 19999, 30000].map((t) => ayahAt(times, t)), [0, 0, 1, 1, 2, 2, 2]);
  assert.equal(ayahAt([0, 0, 9000, 20000], 0), 1); // no lead-in: the first ayah at once
});

test("play keys", () => {
  assert.deepEqual(parsePlayKey(playKey("warsh", 2, 255)), { riwaya: "warsh", surah: 2, ayah: 255 });
  assert.equal(parsePlayKey("2:255"), null);
  assert.equal(parsePlayKey(undefined), null);
});

test("settings: an unknown reciter is the default one", () => {
  assert.equal(parseSettings('{"reciter":"banna"}').reciter, "banna");
  assert.equal(parseSettings('{"reciter":"x"}').reciter, "husary");
  assert.equal(parseSettings(null).reciter, "husary");
});
