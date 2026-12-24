import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { gharibKey, gharibWordKeys, parseGharibKey, samePhrase } from "./gharib.ts";

describe("gharibWordKeys", () => {
  test("marks every word of an entry, and a word in two entries with both keys", () => {
    // 41:41: «إِنَّ ٱلَّذِينَ كَفَرُوا۟ بِٱلذِّكْرِ» (words 0–3) and «بِٱلذِّكْرِ» (word 3)
    const keys = gharibWordKeys([
      { key: gharibKey(41, 41, 1), from: 3, to: 3 },
      { key: gharibKey(41, 41, 2), from: 8, to: 8 },
      { key: gharibKey(41, 41, 3), from: 0, to: 3 },
    ]);
    assert.deepEqual(keys, { 0: "41:41:3", 1: "41:41:3", 2: "41:41:3", 3: "41:41:1 41:41:3", 8: "41:41:2" });
  });
  test("skips an entry not located in the ayah", () => {
    assert.deepEqual(gharibWordKeys([{ key: "2:78:1", from: -1, to: -1 }]), {});
  });
});

test("parseGharibKey", () => {
  assert.deepEqual(parseGharibKey("2:255:3"), { surah: 2, ayah: 255 });
  assert.equal(parseGharibKey("2:255"), null);
});

test("samePhrase: words of one entry, not of two side by side", () => {
  assert.ok(samePhrase("41:41:3", "41:41:1 41:41:3"));
  assert.ok(!samePhrase("2:19:1", "2:19:2"));
  assert.ok(!samePhrase("2:19:1", undefined) && !samePhrase("", ""));
});
