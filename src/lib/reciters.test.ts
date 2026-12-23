import { test } from "node:test";
import assert from "node:assert/strict";
import { RIWAYAT, parseSettings } from "./prefs.ts";
import { FIRST_TIME, RECITERS, RECORDINGS, inSpan, placeAfter, repeatStart, ayahAt, basmalaUrl, comparePlaces, hasAudio, openingOf, opensWithBasmala, parsePlayKey, placeBeside, playKey, recitersOf, recordingFor, surahUrl, wholeSurah, type Place, type RecitationTimes, type Repeat, type Span } from "./reciters.ts";

test("recordings: known reciters and riwayat, one of each at most", () => {
  for (const r of RECORDINGS) {
    assert.ok(RECITERS.some((x) => x.id === r.reciter), r.id);
    assert.ok(RIWAYAT.some((x) => x.id === r.riwaya), r.id);
    assert.equal(r.id, `${r.reciter}-${r.riwaya}`);
  }
  assert.equal(new Set(RECORDINGS.map((r) => r.id)).size, RECORDINGS.length);
  assert.equal(recitersOf("hafs").length, RECITERS.length); // every reciter in Hafs
});

test("the order the riwayat and the reciters are listed in", () => {
  assert.deepEqual(RIWAYAT.map((r) => r.id), ["hafs", "warsh", "qalun", "duri"]);
  assert.deepEqual(RECITERS.map((r) => r.id), ["husary", "abdulbasit", "minshawi", "banna"]);
  for (const r of RIWAYAT) assert.ok(hasAudio(r.id), r.id); // only those with a recitation
});

test("settings: a riwaya no longer offered is Hafs", () => {
  assert.equal(parseSettings('{"riwaya":"bazzi"}').riwaya, "hafs");
  assert.equal(parseSettings('{"riwaya":"warsh"}').riwaya, "warsh");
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
  const abdulbasit = recordingFor("abdulbasit", "hafs")!;
  assert.equal(surahUrl(abdulbasit, 3), "https://download.quranicaudio.com/qdc/abdul_baset/murattal/3.mp3");
  assert.equal(surahUrl(abdulbasit, 2), "https://download.quranicaudio.com/quran/abdul_basit_murattal/002.mp3"); // one that can be sought in
  assert.equal(basmalaUrl(abdulbasit, 2), "https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/002000.mp3");
});

// Every surah of two ayahs, but for its opening: a basmala of its own time, or (al-Baqara) in the first ayah's.
const TIMES: RecitationTimes = Array.from({ length: 114 }, (_, i) => (i === 1 ? [0, 0, 9000, 20000] : [0, 5000, 9000, 20000]));
const at = (surah: number, ayah: number, riwaya = "hafs"): Place => ({ riwaya, surah, ayah });

test("openingOf: the basmala where it can be started from", () => {
  const husary = recordingFor("husary", "hafs")!;
  assert.equal(openingOf(husary, TIMES, 3), 0);
  assert.equal(openingOf(husary, TIMES, 1), 1);
  assert.equal(openingOf(husary, TIMES, 9), 1);
  assert.equal(openingOf(husary, TIMES, 2), 1); // starts with the first ayah's time
  assert.equal(openingOf(recordingFor("abdulbasit", "hafs")!, TIMES, 2), 0); // in a file of its own
  assert.equal(openingOf(recordingFor("husary", "warsh")!, TIMES, 1), 0);
});

test("placeBeside: from surah to surah, and nothing past the mushaf's ends", () => {
  const husary = recordingFor("husary", "hafs")!;
  const beside = (p: Place, by: 1 | -1) => placeBeside(husary, TIMES, p, by);
  assert.deepEqual(beside(at(3, 1), 1), at(3, 2));
  assert.deepEqual(beside(at(3, 2), 1), at(4, 0));
  assert.deepEqual(beside(at(4, 0), 1), at(4, 1));
  assert.deepEqual(beside(at(8, 2), 1), at(9, 1)); // no basmala before al-Tawba
  assert.deepEqual(beside(at(1, 2), 1), at(2, 1));
  assert.equal(beside(at(114, 2), 1), null);
  assert.deepEqual(beside(at(4, 1), -1), at(4, 0));
  assert.deepEqual(beside(at(4, 0), -1), at(3, 2));
  assert.deepEqual(beside(at(2, 1), -1), at(1, 2)); // not to a basmala that is the first ayah again
  assert.equal(beside(at(1, 1), -1), null);
});

test("comparePlaces: the order of the mushaf", () => {
  assert.ok(comparePlaces(at(2, 5), at(3, 1)) < 0);
  assert.ok(comparePlaces(at(3, 2), at(3, 1)) > 0);
  assert.equal(comparePlaces(at(3, 2), at(3, 2)), 0);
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

/** Every place recited, from a start, until it stops (or `most` of them). */
function recited(repeat: Repeat | null, from: Place, most = 30, only: Span | null = null) {
  const r = recordingFor("husary", "hafs")!;
  const out: string[] = [];
  let count = FIRST_TIME;
  for (let place: Place | null = from; place && out.length < most; ) {
    out.push(`${place.surah}:${place.ayah}`);
    ({ place, count } = placeAfter(r, TIMES, place, repeat, count, only));
  }
  return out.join(" ");
}

test("placeAfter: on through the mushaf when nothing is repeated", () => {
  assert.equal(recited(null, at(3, 1), 5), "3:1 3:2 4:0 4:1 4:2");
  assert.equal(recited(null, at(114, 1)), "114:1 114:2");
});

test("placeAfter: a surah alone, to its end", () => {
  assert.equal(recited(null, at(3, 0), 30, wholeSurah(at(3, 1))), "3:0 3:1 3:2");
  assert.equal(recited(null, at(114, 1), 30, wholeSurah(at(114, 1))), "114:1 114:2");
});

test("placeAfter: some ayahs alone, to the last of them", () => {
  const alone = (from: Place, to: Place, start = from) => recited(null, start, 30, { from, to });
  assert.equal(alone(at(3, 1), at(3, 1)), "3:1");
  assert.equal(alone(at(3, 1), at(3, 2)), "3:1 3:2"); // to the surah's end: not the next one's basmala
  assert.equal(alone(at(3, 2), at(4, 1)), "3:2 4:0 4:1");
  assert.equal(alone(at(4, 2), at(4, 2), at(4, 0)), "4:0 4:1 4:2"); // a seek that landed before them
});

test("placeAfter: each ayah, then the whole of them, as often as asked", () => {
  const repeat = { from: at(3, 1), to: at(3, 2), each: 2, rounds: 2 };
  // The basmala goes with each round, but is not repeated with the ayahs.
  assert.equal(recited(repeat, at(3, 0)), "3:0 3:1 3:1 3:2 3:2 3:0 3:1 3:1 3:2 3:2");
  assert.equal(recited({ from: at(3, 2), to: at(4, 1), each: 1, rounds: 2 }, at(3, 2)), "3:2 4:0 4:1 3:2 4:0 4:1");
  assert.equal(recited({ from: at(3, 2), to: at(3, 2), each: 1, rounds: Infinity }, at(3, 2), 4), "3:2 3:2 3:2 3:2");
});

test("repeatStart: without the basmala for the first ayah alone", () => {
  const r = recordingFor("husary", "hafs")!;
  assert.equal(repeatStart(r, TIMES, { from: at(3, 1), to: at(3, 1), each: 1, rounds: 3 }).ayah, 1);
  assert.equal(repeatStart(r, TIMES, { from: at(3, 1), to: at(3, 2), each: 1, rounds: 3 }).ayah, 0);
});

test("inSpan: the basmala goes with the surah's first ayah", () => {
  const repeat = { from: at(3, 1), to: at(4, 1), each: 1, rounds: 1 };
  assert.ok(inSpan(repeat, at(3, 0)) && inSpan(repeat, at(4, 0)) && inSpan(repeat, at(4, 1)));
  assert.ok(!inSpan(repeat, at(4, 2)) && !inSpan(repeat, at(2, 2)) && !inSpan(repeat, at(3, 1, "warsh")));
});
