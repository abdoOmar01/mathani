"use client";

import { chooseReciter } from "@/components/AudioPlayer";
import { Picker } from "@/components/Picker";
import { RIWAYAT, type RiwayaKey } from "@/lib/prefs";
import { RECORDINGS, hasAudio, recitersOf, recordingFor, type ReciterId } from "@/lib/reciters";

/** A riwaya's rawi: «ورش» of «ورش عن نافع». */
const rawiOf = (label: string) => label.split(" عن ")[0];

const RIWAYA_OPTIONS = RIWAYAT.map((r) => {
  const rawi = rawiOf(r.label);
  return { value: r.id, title: rawi, sub: r.label.slice(rawi.length + 1), badge: hasAudio(r.id) ? "تلاوة" : undefined };
});

/** The riwaya read in; those that can be listened to are marked. */
export function RiwayaPicker({ value, onChange }: { value: RiwayaKey; onChange: (riwaya: RiwayaKey) => void }) {
  return <Picker label="الرواية" value={value} options={RIWAYA_OPTIONS} onChange={onChange} />;
}

/** «حفص، ورش، قالون»: the riwayat a reciter recorded. */
const riwayatOf = (reciter: ReciterId) =>
  RIWAYAT.filter((r) => RECORDINGS.some((x) => x.reciter === reciter && x.riwaya === r.id))
    .map((r) => rawiOf(r.label))
    .join("، ");

/** Who recites a riwaya, among those who recorded it; those whose words are followed as they recite are marked. */
export function ReciterPicker({ riwaya, value, variant }: { riwaya: string; value: ReciterId; variant?: "field" | "inline" }) {
  const options = recitersOf(riwaya).map((r) => ({ value: r.id, title: r.name, sub: riwayatOf(r.id), badge: recordingFor(r.id, riwaya)?.words ? "كلمة بكلمة" : undefined }));
  return <Picker label="القارئ" value={recordingFor(value, riwaya)?.reciter ?? value} options={options} onChange={chooseReciter} variant={variant} />;
}
