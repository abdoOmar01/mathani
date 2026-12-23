// The recitation player: one <audio> element for the whole app, outside React, so it plays on while
// pages turn. Components read its state with subscribePlayer() / getPlayer() (AudioPlayer, the bar) and
// call play(), playOnly(), toggleSurah(), toggle(), step() and stop(). See src/lib/reciters.ts for the recordings.
//
// It is made to go on with the phone locked, where the browser stops a page that falls silent and may
// refuse to start one:
// - it recites on from surah to surah (unless one, or some ayahs, are played alone), giving the same element its next file in the very event that ends
//   the one before (ayahEnded), with nothing to wait for: the times of every surah are loaded already;
// - a short next file is downloaded ahead, so that not even the network is waited for (fetchAhead);
// - a file that fails or stalls is loaded again where it stopped, several times, before giving up
//   (recover);
// - repeating, and stopping by the sleep timer, happen at an ayah's end, by the element's own time (follow):
//   no timer of the page's own decides them, which a phone would put off;
// - the lock screen's buttons (Media Session) work from here, not from a component.
import { load, peek, type DataMeta } from "./ayah-data.ts";
import { SETTINGS_KEY, parseSettings, readPref, subscribePrefs } from "./prefs.ts";
import { arNum } from "./quran-text.ts";
import { getReaderPage, pageHolds } from "./reader-page.ts";
import {
  FIRST_TIME,
  ayahAt,
  ayahCount,
  basmalaUrl,
  inSpan,
  openingOf,
  placeAfter,
  placeBeside,
  repeatStart,
  recitationFile,
  reciterName,
  recordingFor,
  surahUrl,
  wholeSurah,
  wordAt,
  wordsFile,
  type Place,
  type RecitationTimes,
  type Recording,
  type Repeat,
  type RepeatCount,
  type Span,
  type WordTimes,
} from "./reciters.ts";

export interface PlayerState {
  /** What is being recited (ayah 0: the basmala before the surah). */
  place: Place;
  recording: Recording;
  /** Its name for the bar and the lock screen: «سورة البقرة · الآية ٢٥٥». */
  title: string;
  /** Whether there is an ayah before and after it; neither until the times are loaded. */
  before: boolean;
  after: boolean;
  status: "loading" | "playing" | "paused";
}

/** How it recites (<PlayOptions>), until it is stopped. */
export interface PlayerOptions {
  /** The ayahs recited over and over, and which time it is. */
  repeat: Repeat | null;
  count: RepeatCount;
  /** The ayahs played alone, those selected (playOnly) or a surah (toggleSurah): it stops at their end. Never with `repeat`. */
  only: Span | null;
  /** The sleep timer: it stops at the end of the ayah being recited at that time (Date.now()), or at the surah's end. */
  sleep: number | "surah" | null;
}
const PLAIN: PlayerOptions = { repeat: null, count: FIRST_TIME, only: null, sleep: null };

let state: PlayerState | null = null;
let options = PLAIN;
const listeners = new Set<() => void>();
export const getPlayer = () => state;
export const getPlayerOptions = () => options;
export function subscribePlayer(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
function set(next: PlayerState | null) {
  state = next;
  showOnLockScreen();
  listeners.forEach((fn) => fn());
}
function setOptions(patch: Partial<PlayerOptions>) {
  options = { ...options, ...patch };
  listeners.forEach((fn) => fn());
}

let onError = () => {};
/** What to do when a recitation cannot be loaded or played (AudioPlayer shows a message). */
export function onPlayerError(fn: () => void) {
  onError = fn;
}

const META = "/data/meta.json";
const settings = () => parseSettings(readPref(SETTINGS_KEY));
const chosenReciter = () => settings().reciter;

let audio: HTMLAudioElement | null = null;
/** The recording's times, once loaded: what is needed to move from place to place. */
let times: RecitationTimes | null = null;
/** The file in the element, by its address (its `src` may be a copy downloaded ahead). */
let file = "";
/** Where the file must be before its time says which ayah it is at (seconds), until it is there. */
let seekTo: number | null = null;
/** The latest play(): anything an earlier one was still waiting for is dropped. */
let session = 0;
/** Whether the reader wants it playing: what tells a stall, to recover from, from a pause. */
let wanted = false;
/** Stopped by itself, at an ayah it has still to be moved to (rest). */
let resting = false;

const titleOf = ({ surah, ayah }: Place) => {
  const name = peek<DataMeta>(META)?.surahs[surah - 1]?.name;
  return `${name ? `سورة ${name} · ` : ""}${ayah ? `الآية ${arNum(ayah)}` : "البسملة"}`;
};

/** The state at a place of the recording. */
function at(place: Place, recording: Recording, status: PlayerState["status"]): PlayerState {
  const beside = (by: 1 | -1) => !!times && !!placeBeside(recording, times, place, by);
  return { place, recording, title: titleOf(place), before: beside(-1), after: beside(1), status };
}
function setStatus(status: PlayerState["status"]) {
  if (state && state.status !== status) set({ ...state, status });
}

/** Whether a place is a basmala in a file of its own (Recording.basmala). */
const inOwnFile = (r: Recording, { ayah }: Place) => ayah === 0 && !!r.basmala;
const fileOf = (r: Recording, place: Place) => (inOwnFile(r, place) ? basmalaUrl(r, place.surah) : surahUrl(r, place.surah));

// ---------- the element ----------

function element() {
  if (audio) return audio;
  const a = new Audio();
  a.preload = "auto";
  // Safari ignores a position set before it knows the file's length: set again once it does.
  a.addEventListener("loadedmetadata", () => {
    if (seekTo !== null && Math.abs(a.currentTime - seekTo) > 0.05) a.currentTime = seekTo;
    else seekTo = null;
  });
  // Wherever it landed: in an mp3 that may be a little off.
  a.addEventListener("seeked", () => {
    seekTo = null;
  });
  a.addEventListener("timeupdate", follow);
  a.addEventListener("playing", () => setStatus("playing"));
  // Still arriving, however slowly: not stalled.
  a.addEventListener("progress", () => {
    movedAt = Date.now();
  });
  a.addEventListener("waiting", () => {
    if (wanted) setStatus("loading");
  });
  // A pause that is not this module's: a call, another app, the headphones taken off. Also fired at a
  // file's end, which is none.
  a.addEventListener("pause", () => {
    if (!a.paused || a.ended || !wanted) return;
    wanted = false;
    clearRetry();
    setStatus("paused");
  });
  a.addEventListener("ended", () => {
    if (!state || !times || !wanted) return;
    // The connection cut short, not the file's end: it is in its last ayah then.
    if (!inOwnFile(state.recording, state.place) && state.place.ayah < times[state.place.surah - 1].length - 2) recover();
    else ayahEnded();
  });
  a.addEventListener("error", () => {
    if (state && a.getAttribute("src")) recover();
  });
  // The speed chosen, now and as it changes; a new file starts at the default one.
  const setSpeed = () => {
    a.defaultPlaybackRate = a.playbackRate = settings().speed;
  };
  setSpeed();
  subscribePrefs(setSpeed);
  audio = a;
  return a;
}

/** The next look at whether an ayah has ended, when that is near: "timeupdate" comes four times a second at best. */
let look: ReturnType<typeof setTimeout> | undefined;

/** Where the recitation has got to: the ayah, the surah's end. */
function follow() {
  const a = element();
  if (!state || !times || seekTo !== null || a.paused) return;
  moved(a.currentTime);
  if (inOwnFile(state.recording, state.place)) return;
  const t = times[state.place.surah - 1];
  const ms = a.currentTime * 1000;
  // At the surah's end too: some files have more after it.
  while (ms >= t[state.place.ayah + 1]) if (!ayahEnded()) return;
  const { place, recording, status } = state;
  // A seek that landed well before its ayah: what is heard. Not while repeating, which would count from there.
  if (!options.repeat && t[place.ayah] - ms >= 500) set(at({ ...place, ayah: ayahAt(t, ms) }, recording, status));
  const left = t[place.ayah + 1] - ms;
  clearTimeout(look);
  if (left < 1000) look = setTimeout(follow, left / a.playbackRate);
  if (t.at(-1)! - ms < AHEAD_MS) fetchAhead();
}

/**
 * The ayah (or basmala) at `state` has been recited: on to what comes after it. Returns whether that is
 * simply the ayah after it in the file, which is playing on.
 */
function ayahEnded(): boolean {
  if (!state || !times) return false;
  const { recording, place, status } = state;
  const { repeat, sleep } = options;
  const next = placeAfter(recording, times, place, repeat, options.count, options.only);
  if (next.count.said !== options.count.said || next.count.round !== options.count.round) setOptions({ count: next.count });
  const surahEnded = place.ayah === ayahCount(times, place.surah) && next.count.said === 1;
  const asleep = sleep === "surah" ? surahEnded : sleep !== null && Date.now() >= sleep;
  // Repeated as often as asked, it waits at the first ayah, to be started again.
  const to = next.place ?? (repeat && repeatStart(recording, times, repeat));
  if (!to) stop();
  else if (asleep || !next.place) {
    if (asleep) setOptions({ sleep: null });
    rest(to);
  } else if (to.surah === place.surah && to.ayah === place.ayah + 1 && !inOwnFile(recording, place)) {
    set(at(to, recording, status));
    return true;
  } else goTo(to);
  return false;
}

/** Stops by itself, to go on from a place when asked. */
function rest(place: Place) {
  if (!state) return;
  wanted = false;
  resting = true;
  clearRetry();
  element().pause();
  set(at(place, state.recording, "paused"));
}

function start() {
  const id = session;
  const from = file;
  wanted = true;
  watch();
  element()
    .play()
    .catch((e: unknown) => {
      if (id !== session || from !== file || !state || !wanted) return;
      const name = e instanceof DOMException ? e.name : "";
      if (name === "AbortError") return; // another file or a pause took its place
      if (name === "NotAllowedError") {
        // The browser wants a tap: the bar's button, or the lock screen's, goes on from here.
        wanted = false;
        setStatus("paused");
      } else recover();
    });
}

/** Puts a file in the element, at a time (seconds), from the copy downloaded ahead if there is one. */
function open(url: string, seconds: number) {
  const a = element();
  file = url;
  seekTo = seconds;
  reached = openedAt = seconds;
  const copy = copies.get(url);
  a.src = copy?.blob ?? url;
  a.currentTime = seconds;
  // One still downloading is of no use now: the element loads the file itself.
  if (copy && !copy.blob) dropCopy(url);
}

/** Recites from a place of the recording, whose times are loaded. */
function goTo(place: Place) {
  if (!state || !times) return;
  const { recording } = state;
  clearRetry();
  clearTimeout(look);
  broken = false;
  resting = false;
  const url = fileOf(recording, place);
  const seconds = inOwnFile(recording, place) ? 0 : times[place.surah - 1][place.ayah] / 1000;
  const a = element();
  if (file === url && a.getAttribute("src") && !a.error) {
    seekTo = seconds;
    reached = seconds;
    a.currentTime = seconds;
  } else open(url, seconds);
  // Going on in the same status: a pause between two surahs is not worth showing.
  set(at(place, recording, a.paused ? "loading" : state.status));
  start();
}

// ---------- the next file, ahead ----------

/** How long before a surah's end the files after it are downloaded. */
const AHEAD_MS = 60_000;
/** The largest file downloaded whole ahead: 5 to 12 minutes; a longer one streams, as any does. */
const AHEAD_BYTES = 12_000_000;
const copies = new Map<string, { blob?: string; abort: AbortController }>();

function dropCopy(url: string) {
  const copy = copies.get(url);
  if (!copy) return;
  copies.delete(url);
  copy.abort.abort();
  if (copy.blob) URL.revokeObjectURL(copy.blob);
}

/** Downloads what comes after the surah being recited: the next one, and its basmala if it is apart. */
function fetchAhead() {
  if (!state || !times) return;
  const { recording: r, place } = state;
  const next = placeBeside(r, times, { ...place, ayah: ayahCount(times, place.surah) }, 1);
  // Nor when the ayahs repeated end in this surah, or those played alone.
  if (!next || (options.repeat && !inSpan(options.repeat, next)) || (options.only && !inSpan(options.only, next))) return;
  const urls = [...new Set([fileOf(r, next), surahUrl(r, next.surah)])];
  for (const url of copies.keys()) if (url !== file && !urls.includes(url)) dropCopy(url);
  for (const url of urls) {
    if (copies.has(url)) continue;
    const abort = new AbortController();
    const copy: { blob?: string; abort: AbortController } = { abort };
    copies.set(url, copy);
    fetch(url, { signal: abort.signal })
      .then(async (res) => {
        const size = Number(res.headers.get("content-length"));
        if (!res.ok || !size || size > AHEAD_BYTES) return abort.abort();
        const body = await res.blob();
        if (copies.get(url) === copy) copy.blob = URL.createObjectURL(new Blob([body], { type: "audio/mpeg" }));
      })
      .catch(() => {}); // it is streamed instead
  }
}

// ---------- failures ----------

/** Waits (ms) before loading a file again, one after the other: about two minutes in all. */
const RETRIES = [0, 1000, 2000, 4000, 8000, 15_000, 30_000, 30_000, 30_000];
/** The same when nothing has been heard yet: the reader is there, waiting to be told. */
const FIRST_RETRIES = [500, 2000];
/** Playing, yet not moving, and nothing arriving, for this long (ms): stalled. */
const STALL_MS = 10_000;

let attempts = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
let watcher: ReturnType<typeof setInterval> | undefined;
/** Whether any of it has been heard since play(). */
let heard = false;
/** The last time in the file it was at (seconds), and when it last moved. */
let reached = 0;
let movedAt = 0;
/** Where in the file it was last opened (seconds). */
let openedAt = 0;
/** Given up on the file: playing again loads it again. */
let broken = false;

function moved(seconds: number) {
  if (seconds === reached) return;
  heard = true;
  // Loading it again has worked, unless it stops at the same place over and over.
  if (seconds - openedAt > 3) attempts = 0;
  reached = seconds;
  movedAt = Date.now();
}

function clearRetry() {
  clearTimeout(retry);
  retry = undefined;
}

/** Looks, while it should be playing, whether it is. */
function watch() {
  movedAt = Date.now();
  watcher ??= setInterval(() => {
    if (!wanted) {
      clearInterval(watcher);
      watcher = undefined;
    } else if (!retry && Date.now() - movedAt > STALL_MS) recover();
  }, 2000);
}

/** The file failed, or stalled: loads it again where it was, after a wait. */
function recover() {
  if (!state || !wanted || retry) return;
  const waits = heard ? RETRIES : FIRST_RETRIES;
  if (attempts >= waits.length) {
    wanted = false;
    broken = true;
    element().pause();
    setStatus("paused");
    onError();
    return;
  }
  setStatus("loading");
  retry = setTimeout(reload, waits[attempts++]);
}

function reload() {
  clearRetry();
  if (!state) return;
  dropCopy(file); // in case it is the copy that is bad
  broken = false;
  open(file, reached);
  start();
}

/** The connection is back, or the reader is: no need to wait longer. */
function retryNow() {
  if (retry && wanted) reload();
}

// ---------- the word ----------

/** The word being recited, by its number in its ayah (from 0). */
export interface RecitedWord {
  place: Place;
  word: number;
}
let onWord: ((word: RecitedWord | null) => void) | null = null;
let shownWord = "";
let frame = 0;

/**
 * Tells `fn` the word being recited, as it changes, where the recording's words are timed (null otherwise),
 * until the function returned is called. Apart from the player's state, which changes once an ayah: this is
 * timed frame by frame, from the element's own clock, and only while the page can be seen.
 */
export function followWords(fn: (word: RecitedWord | null) => void) {
  onWord = fn;
  shownWord = "";
  frame ||= requestAnimationFrame(tick);
  return () => {
    if (onWord !== fn) return;
    onWord = null;
    cancelAnimationFrame(frame);
    frame = 0;
    fn(null);
  };
}

function tick() {
  frame = requestAnimationFrame(tick);
  follow();
  let at: RecitedWord | null = null;
  if (state && state.recording.words && state.place.ayah && audio && seekTo === null && !resting) {
    const { place, recording } = state;
    const path = wordsFile(recording.id, place.surah);
    const words = peek<WordTimes>(path);
    if (!words) void loadWords(path);
    const word = wordAt(words?.[place.ayah - 1], audio.currentTime * 1000);
    if (word !== null) at = { place, word };
  }
  const key = at ? `${at.place.surah}:${at.place.ayah}:${at.word}` : "";
  if (key === shownWord) return;
  shownWord = key;
  onWord?.(at);
}

/** Loads a surah's word times once; after a failure, not again before a while. */
let failedAt = -Infinity;
async function loadWords(path: string) {
  if (performance.now() - failedAt < 30_000) return;
  if (!(await load(path)).ok) failedAt = performance.now();
}

// ---------- the lock screen ----------

let shown = "";
function showOnLockScreen() {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  const media = navigator.mediaSession;
  media.playbackState = !state ? "none" : state.status === "paused" ? "paused" : "playing";
  const key = state ? `${state.title}|${state.recording.id}` : "";
  if (key === shown) return;
  if (!state || !shown) {
    const actions: [MediaSessionAction, () => void][] = [
      ["play", resume],
      ["pause", pause],
      ["previoustrack", () => step(-1)],
      ["nexttrack", () => step(1)],
    ];
    for (const [action, fn] of actions) media.setActionHandler(action, state ? fn : null);
  }
  shown = key;
  media.metadata = state ? new MediaMetadata({ title: state.title, artist: reciterName(state.recording.reciter), album: "مثاني" }) : null;
}

// ---------- what the reader does ----------

/** Loads what play() needs, so that it can start within the tap that asks for it (Safari insists). */
export function preparePlay(riwaya: string) {
  const r = recordingFor(chosenReciter(), riwaya);
  void load(META);
  if (r) void load(recitationFile(r.id));
}

/**
 * Recites from an ayah on, surah after surah, by the reciter chosen in the settings (or the one who
 * recorded the riwaya). A surah's first ayah is preceded by the basmala.
 */
export const play = (place: Place) => begin(place, null);

/** Recites some ayahs alone, as play() does, and stops at the end of the last. */
export const playOnly = (span: Span) => begin(span.from, span);

/** Whether the surah a listen button names is the one being recited. */
export const isSurahOf = (s: PlayerState | null, { riwaya, surah }: Place) => s?.place.surah === surah && s.place.riwaya === riwaya;

/**
 * The button on a surah's title: recites that surah alone, from its beginning, and stops at its end. While
 * the surah is being recited, however it was started, it pauses it; then it goes on from there, to the
 * surah's end, if it was playing it alone or the ayah is on the page on screen (as the bar's button does).
 */
export function toggleSurah(place: Place) {
  const surah = wholeSurah(place);
  if (!state || !isSurahOf(state, place)) return void begin(place, surah);
  if (state.status !== "paused") return pause();
  const page = getReaderPage();
  const alone = options.only?.to.surah === place.surah && options.only.to.ayah === surah.to.ayah;
  if (!alone && !(page && pageHolds(page, state.place))) return void begin(place, surah);
  if (!options.repeat) setOptions({ only: surah });
  resume();
}

async function begin(place: Place, only: Span | null) {
  const recording = recordingFor(chosenReciter(), place.riwaya);
  if (!recording) return;
  setOptions({ repeat: !only && options.repeat && inSpan(options.repeat, place) ? options.repeat : null, count: FIRST_TIME, only });
  const id = ++session;
  if (!audio) {
    window.addEventListener("online", retryNow);
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && retryNow());
  }
  element().pause();
  clearRetry();
  wanted = false;
  heard = false;
  broken = false;
  attempts = 0;
  resting = false;
  const path = recitationFile(recording.id);
  times = peek<RecitationTimes>(path) ?? null;
  set(at(place, recording, "loading"));
  if (!times || !peek(META)) {
    const [meta, all] = await Promise.all([load<DataMeta>(META), load<RecitationTimes>(path)]);
    if (id !== session || !state) return;
    if (!meta.ok || !all.ok) {
      broken = true;
      setStatus("paused");
      return onError();
    }
    times = all.data;
  }
  goTo(place.ayah <= 1 ? { ...place, ayah: openingOf(recording, times, place.surah) } : place);
}

/** Plays on from where it stopped. */
export function resume() {
  if (!state || wanted) return;
  if (!times) return void begin(state.place, options.only); // what it needs had not loaded
  attempts = 0;
  // A sleep timer that ran out in a pause is done with.
  if (typeof options.sleep === "number" && Date.now() >= options.sleep) setOptions({ sleep: null });
  if (!file || resting) goTo(state.place); // another reciter since, or stopped by itself
  else if (broken || element().error) reload();
  else start();
}

export function pause() {
  if (!state || !times) return; // still loading what it needs to start
  wanted = false;
  clearRetry();
  element().pause();
  setStatus("paused");
}

export function toggle() {
  if (state?.status === "paused") resume();
  else pause();
}

/** To the next ayah, or the one before, in the surah beside it if need be. */
export function step(by: 1 | -1) {
  if (!state || !times) return;
  const to = placeBeside(state.recording, times, state.place, by);
  if (!to) return;
  const { repeat, count } = options;
  // Out of the ayahs repeated, they are no more.
  if (repeat) setOptions(inSpan(repeat, to) ? { count: { ...count, said: 1 } } : { repeat: null, count: FIRST_TIME });
  if (options.only && !inSpan(options.only, to)) setOptions({ only: null }); // nor are those played alone, out of them
  goTo(to);
}

/** Recites ayahs over and over, from the first of them. */
export function playRepeat(repeat: Repeat) {
  setOptions({ repeat, count: FIRST_TIME, only: null });
  void play(repeat.from);
}

/** Changes how often, as it goes on; or, with null, recites on past the ayahs repeated. */
export function changeRepeat(times: Pick<Repeat, "each" | "rounds"> | null) {
  const { repeat } = options;
  if (repeat) setOptions(times ? { repeat: { ...repeat, ...times } } : { repeat: null, count: FIRST_TIME });
}

/** Sets the sleep timer: in some minutes, at the surah's end, or never. */
export function sleepAfter(when: number | "surah" | null) {
  setOptions({ sleep: typeof when === "number" ? Date.now() + when * 60_000 : when });
}

export function stop() {
  session++;
  wanted = resting = false;
  options = PLAIN;
  clearTimeout(look);
  clearRetry();
  seekTo = null;
  file = "";
  for (const url of [...copies.keys()]) dropCopy(url);
  set(null);
  if (audio) {
    audio.pause();
    audio.removeAttribute("src"); // stops downloading the rest of the surah
    audio.load();
  }
}

/** After the reader picks another reciter: the ayah again, in the new voice (once played on, if paused). */
export function reciterChanged() {
  if (!state) return;
  const { place, status } = state;
  const r = recordingFor(chosenReciter(), place.riwaya);
  if (!r || r.id === state.recording.id) return;
  if (status !== "paused") return void begin(place, options.only);
  const id = ++session;
  file = "";
  times = peek<RecitationTimes>(recitationFile(r.id)) ?? null;
  set(at(place, r, "paused"));
  if (times) return;
  void load<RecitationTimes>(recitationFile(r.id)).then((all) => {
    if (id !== session || !state || !all.ok) return;
    times = all.data;
    set(at(place, r, "paused"));
  });
}
