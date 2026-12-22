// The recitation player: one <audio> element for the whole app, outside React, so it plays on while
// pages turn. Components read its state with usePlayer() (AudioPlayer, the bar) and call play(),
// toggle(), step() and stop(). See src/lib/reciters.ts for the recordings.
import { load, type DataMeta } from "./ayah-data.ts";
import { SETTINGS_KEY, parseSettings, readPref } from "./prefs.ts";
import {
  ayahAt,
  ayahUrl,
  opensWithBasmala,
  recitationFile,
  recordingFor,
  surahUrl,
  type Place,
  type RecitationTimes,
  type Recording,
} from "./reciters.ts";

export interface PlayerState {
  /** What is being recited (ayah 0: the basmala before the surah). */
  place: Place;
  recording: Recording;
  /** The surah's ayahs in the riwaya's count; 0 until loaded. */
  count: number;
  status: "loading" | "playing" | "paused";
}

let state: PlayerState | null = null;
const listeners = new Set<() => void>();
export const getPlayer = () => state;
export function subscribePlayer(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
function set(next: PlayerState | null) {
  state = next;
  listeners.forEach((fn) => fn());
}
const patch = (p: Partial<PlayerState>) => {
  if (state) set({ ...state, ...p });
};

let onError = () => {};
/** What to do when a recitation cannot be loaded or played (AudioPlayer shows a message). */
export function onPlayerError(fn: () => void) {
  onError = fn;
}

const META = "/data/meta.json";
const chosenReciter = () => parseSettings(readPref(SETTINGS_KEY)).reciter;

let audio: HTMLAudioElement | null = null;
/** The next ayah's file, for a recording with a file per ayah: loaded ahead, so there is no gap. */
let ahead: HTMLAudioElement | null = null;
/** The surah's times, while a recording of one file per surah plays (null: a file per ayah). */
let times: number[] | null = null;
/** Where the file must be before its time says which ayah it is at (seconds), until it is there. */
let seekTo: number | null = null;
/** The latest play(): anything an earlier one was still waiting for is dropped. */
let session = 0;

function element() {
  if (audio) return audio;
  const a = new Audio();
  a.preload = "auto";
  // Safari ignores a position set before it knows the file's length: set again once it does.
  a.addEventListener("loadedmetadata", () => {
    if (seekTo !== null && Math.abs(a.currentTime - seekTo) > 0.05) a.currentTime = seekTo;
    else seekTo = null;
  });
  a.addEventListener("seeked", () => {
    if (seekTo !== null && Math.abs(a.currentTime - seekTo) < 0.5) seekTo = null;
  });
  a.addEventListener("timeupdate", () => {
    if (!state || !times || seekTo !== null || a.paused) return;
    const ms = a.currentTime * 1000;
    if (ms >= times.at(-1)!) return stop(); // the surah's end (some files have more after it)
    const ayah = ayahAt(times, ms);
    if (ayah !== state.place.ayah) patch({ place: { ...state.place, ayah } });
  });
  a.addEventListener("playing", () => patch({ status: "playing" }));
  a.addEventListener("waiting", () => patch({ status: "loading" }));
  a.addEventListener("pause", () => {
    // Also fired at a file's end and as another is loaded: not a pause of the reader's.
    if (!a.ended && state?.status === "playing") patch({ status: "paused" });
  });
  a.addEventListener("ended", () => {
    if (!state) return;
    if (times || state.place.ayah >= state.count) stop();
    else startAyah(state.place.ayah + 1);
  });
  a.addEventListener("error", () => {
    if (state && a.getAttribute("src")) fail();
  });
  audio = a;
  return a;
}

/** The file could not be loaded: playing again loads it again. */
let broken = false;

function fail() {
  if (!state || broken) return;
  broken = true;
  patch({ status: "paused" });
  onError();
}

function start() {
  const id = session;
  element()
    .play()
    .catch((e: unknown) => {
      if (id !== session || !state) return;
      const name = e instanceof DOMException ? e.name : "";
      if (name === "AbortError") return; // another file or a pause took its place
      if (name === "NotAllowedError") patch({ status: "paused" }); // the browser wants a tap on the bar
      else fail();
    });
}

/** Plays an ayah's own file (a recording with a file per ayah). */
function startAyah(ayah: number) {
  if (!state) return;
  const { recording, place, count } = state;
  const a = element();
  seekTo = null;
  a.src = ayahUrl(recording, place.surah, ayah);
  patch({ place: { ...place, ayah } });
  start();
  if (ayah < count) {
    ahead ??= new Audio();
    ahead.preload = "auto";
    ahead.src = ayahUrl(recording, place.surah, ayah + 1);
  }
}

/** Moves the surah's file to an ayah, from its first word (0: from the surah's opening). */
function seekAyah(ayah: number) {
  if (!state || !times) return;
  seekTo = times[ayah] / 1000;
  element().currentTime = seekTo;
  patch({ place: { ...state.place, ayah } });
}

/** Loads what play() needs, so that it can start within the tap that asks for it (Safari insists). */
export function preparePlay(riwaya: string) {
  const r = recordingFor(chosenReciter(), riwaya);
  void load(META);
  if (r?.kind === "surah") void load(recitationFile(r.id));
}

/**
 * Recites from an ayah to the end of its surah, by the reciter chosen in the settings (or the one who
 * recorded the riwaya). The first ayah is preceded by the basmala.
 */
export async function play(place: Place) {
  const recording = recordingFor(chosenReciter(), place.riwaya);
  if (!recording) return;
  const id = ++session;
  broken = false;
  element().pause();
  set({ place, recording, count: 0, status: "loading" });
  const timed = recording.kind === "surah";
  const [meta, all] = await Promise.all([load<DataMeta>(META), timed ? load<RecitationTimes>(recitationFile(recording.id)) : null]);
  if (id !== session || !state) return;
  if (!meta.ok || (all && !all.ok)) return fail();
  times = all?.ok ? all.data[place.surah - 1] : null;
  const count = times ? times.length - 2 : meta.data.surahs[place.surah - 1].ayahs;
  const ayah = place.ayah === 1 && opensWithBasmala(place.riwaya, place.surah) ? 0 : place.ayah;
  patch({ count });
  if (!times) return startAyah(ayah);
  const a = element();
  const url = surahUrl(recording, place.surah);
  if (a.src !== url || a.error) a.src = url;
  seekAyah(ayah);
  start();
}

/** Pauses, or plays on from where it stopped. */
export function toggle() {
  if (!state) return;
  const a = element();
  if (broken) void play(state.place);
  else if (!state.count) return; // still loading what it needs to start
  else if (a.paused) start();
  else {
    a.pause();
    patch({ status: "paused" });
  }
}

/** To the next ayah of the surah, or the one before. */
export function step(by: 1 | -1) {
  if (!state) return;
  const first = opensWithBasmala(state.place.riwaya, state.place.surah) ? 0 : 1;
  const ayah = Math.max(state.place.ayah + by, first);
  if (!state.count || ayah > state.count) return;
  if (!times) return startAyah(ayah);
  seekAyah(ayah);
  if (element().paused) start();
}

export function stop() {
  session++;
  seekTo = null;
  const a = audio;
  set(null);
  if (a) {
    a.pause();
    a.removeAttribute("src"); // stops downloading the rest of the surah
    a.load();
  }
  ahead?.removeAttribute("src");
}

/** After the reader picks another reciter: the ayah again, in the new voice. */
export function reciterChanged() {
  if (!state) return;
  const r = recordingFor(chosenReciter(), state.place.riwaya);
  if (r && r.id !== state.recording.id) void play(state.place);
}
