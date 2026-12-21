"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { showToast } from "@/components/AyahActions";
import { findAnchor } from "@/components/ScrollToHash";
import { load, type DataMeta } from "@/lib/ayah-data";
import { getPlayer, onPlayerError, preparePlay, reciterChanged, step, stop, subscribePlayer, toggle } from "@/lib/player";
import { SETTINGS_KEY, parseSettings, readPref, writePref } from "@/lib/prefs";
import { arNum, ayahAnchor } from "@/lib/quran-text";
import { parsePlayKey, reciterName, recitersOf, type Place, type ReciterId } from "@/lib/reciters";

/** Saves the chosen reciter; what is playing goes on in the new voice. */
export function chooseReciter(reciter: ReciterId) {
  writePref(SETTINGS_KEY, JSON.stringify({ ...parseSettings(readPref(SETTINGS_KEY)), reciter }));
  reciterChanged();
}

/** Whether any of an element is on the screen, between the header and the player. */
function onScreen(el: HTMLElement | undefined) {
  if (!el) return false;
  const { top, bottom } = el.getBoundingClientRect();
  return bottom > 56 && top < innerHeight - 56;
}

/**
 * Keeps the reader's page with the recitation: from ayah `from` to `to`, turns the page when this one
 * holds the first and not the second, or scrolls to it. A reader who has gone elsewhere (another
 * page, or scrolled away from the ayah that was being recited) is left there.
 */
function follow(from: Place, to: Place) {
  const page = document.querySelector<HTMLElement>(`[data-reader="${to.riwaya}"]`);
  if (!page || !from.ayah || !to.ayah) return;
  const has = (p: Place) => !!page.querySelector(`[data-anchor="${ayahAnchor(p.surah, p.ayah)}"]`);
  if (!has(from)) return;
  if (!has(to)) {
    // The pager's link: PageTurn takes the click and animates the turn.
    page.querySelector<HTMLElement>(`a[rel="${to.ayah > from.ayah ? "next" : "prev"}"]`)?.click();
    return;
  }
  const el = findAnchor(ayahAnchor(to.surah, to.ayah));
  if (!el || !onScreen(findAnchor(ayahAnchor(from.surah, from.ayah)))) return;
  const { top, bottom } = el.getBoundingClientRect();
  if (top >= 56 && bottom <= innerHeight - 72) return;
  const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A row taller than the screen is read from its top.
  el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: bottom - top > innerHeight * 0.6 ? "start" : "center" });
}

const ICON = "size-10 grid shrink-0 place-items-center rounded-full hover:bg-accent-soft disabled:opacity-40";

/**
 * The recitation's bar, at the bottom of every page while something is playing (src/lib/player.ts):
 * the ayah, the ayahs before and after, pause, the reciter, and close. It also marks the ayah in the
 * reader, turns the pages with it, and puts it on the phone's lock screen (Media Session).
 */
export function AudioPlayer() {
  const player = useSyncExternalStore(subscribePlayer, getPlayer, () => null);
  const [surahs, setSurahs] = useState<DataMeta["surahs"] | null>(null);
  const open = !!player;
  const { riwaya, surah, ayah } = player?.place ?? {};

  useEffect(() => {
    onPlayerError(() => showToast("تعذّر تشغيل التلاوة. تحقّق من الاتصال ثم أعد المحاولة."));
    // What a listen button needs is loaded as the finger touches it, before the tap is one.
    const onDown = (e: PointerEvent) => {
      const at = parsePlayKey((e.target as Element).closest?.<HTMLElement>("[data-play]")?.dataset.play);
      if (at) preparePlay(at.riwaya);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  useEffect(() => {
    if (open) load<DataMeta>("/data/meta.json").then((m) => m.ok && setSurahs(m.data.surahs));
  }, [open]);

  // Room for the bar (--bottom-bar in globals.css).
  useLayoutEffect(() => {
    if (!open) return;
    document.documentElement.dataset.audio = "";
    return () => {
      delete document.documentElement.dataset.audio;
    };
  }, [open]);

  const was = useRef<Place | null>(null);
  useEffect(() => {
    const before = was.current;
    const now = riwaya !== undefined ? { riwaya, surah: surah!, ayah: ayah! } : null;
    was.current = now;
    if (now && before && before.riwaya === now.riwaya && before.surah === now.surah && before.ayah !== now.ayah) follow(before, now);
  }, [riwaya, surah, ayah]);

  const name = surah !== undefined ? surahs?.[surah - 1]?.name : undefined;
  const title = !surah ? "" : `${name ? `سورة ${name}` : ""} · ${ayah ? `الآية ${arNum(ayah)}` : "البسملة"}`;
  const reciter = player?.recording.reciter;
  const status = player?.status;

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const media = navigator.mediaSession;
    if (!reciter) {
      media.metadata = null;
      media.playbackState = "none";
      return;
    }
    media.metadata = new MediaMetadata({ title, artist: reciterName(reciter), album: "مثاني" });
    media.playbackState = status === "paused" ? "paused" : "playing";
  }, [title, reciter, status]);

  useEffect(() => {
    if (!open || !("mediaSession" in navigator)) return;
    const media = navigator.mediaSession;
    const actions: [MediaSessionAction, () => void][] = [
      ["play", toggle],
      ["pause", toggle],
      ["previoustrack", () => step(-1)],
      ["nexttrack", () => step(1)],
    ];
    for (const [action, fn] of actions) media.setActionHandler(action, fn);
    return () => {
      for (const [action] of actions) media.setActionHandler(action, null);
    };
  }, [open]);

  if (!player || !reciter) return null;
  const { place, count } = player;
  const reciters = recitersOf(place.riwaya);
  const paused = status === "paused";
  return (
    <section className="audio-bar" aria-label="التلاوة">
      {/* The ayah being recited, in the reader's page (its lines, or its row): marked by its anchor, so
          the mark is right on every page as it turns. */}
      {place.ayah > 0 && (
        <style>{`[data-reader="${place.riwaya}"] [data-anchor="${ayahAnchor(place.surah, place.ayah)}"]{background-color:var(--playing);border-radius:.375rem}`}</style>
      )}
      <div className="mx-auto flex h-14 max-w-4xl items-center gap-1 px-2 sm:gap-2 sm:px-4">
        <button type="button" className={ICON} onClick={() => step(-1)} disabled={!count} aria-label="الآية السابقة" title="الآية السابقة">
          <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
            <path d="M6 5v14l10-7zM17 5h2v14h-2z" />
          </svg>
        </button>
        <button type="button" className={`${ICON} bg-accent text-surface hover:bg-accent`} onClick={toggle} aria-label={paused ? "تشغيل" : "إيقاف مؤقت"} title={paused ? "تشغيل" : "إيقاف مؤقت"} data-status={status}>
          <svg viewBox="0 0 24 24" className={`size-5 ${status === "loading" ? "animate-pulse motion-reduce:animate-none" : ""}`} fill="currentColor" aria-hidden>
            {paused ? <path d="M8 5v14l11-7z" /> : <path d="M7 5h4v14H7zM13 5h4v14h-4z" />}
          </svg>
        </button>
        <button type="button" className={ICON} onClick={() => step(1)} disabled={!count || place.ayah >= count} aria-label="الآية التالية" title="الآية التالية">
          <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
            <path d="M18 5v14L8 12zM5 5h2v14H5z" />
          </svg>
        </button>
        <div className="min-w-0 flex-1 text-sm">
          <p className="truncate font-bold" data-now={`${place.riwaya}:${place.surah}:${place.ayah}`}>{title}</p>
          {reciters.length > 1 ? (
            <select
              value={reciter}
              onChange={(e) => chooseReciter(e.target.value as ReciterId)}
              aria-label="القارئ"
              className="max-w-full cursor-pointer truncate bg-transparent text-xs text-muted hover:text-foreground"
            >
              {reciters.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="truncate text-xs text-muted">{reciterName(reciter)}</p>
          )}
        </div>
        <button type="button" className={ICON} onClick={stop} aria-label="إغلاق التلاوة" title="إغلاق">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
    </section>
  );
}
