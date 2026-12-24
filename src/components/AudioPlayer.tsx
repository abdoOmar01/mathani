"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { WordHighlight } from "@/components/WordHighlight";
import { showToast } from "@/components/AyahActions";
import { PlayOptions, repeatLabel } from "@/components/PlayOptions";
import { ReciterPicker } from "@/components/ReaderPickers";
import { findAnchor } from "@/components/ScrollToHash";
import { load, peek, riwayaHref, riwayaIndexFile, surahFile, type DataMeta, type RiwayaIndex, type SurahData } from "@/lib/ayah-data";
import { changeRepeat, getPlayer, getPlayerOptions, onPlayerError, play, preparePlay, reciterChanged, step, stop, subscribePlayer, toggle } from "@/lib/player";
import { SETTINGS_KEY, parseSettings, readPref, subscribePrefs, writePref } from "@/lib/prefs";
import { arNum, ayahHref, recitedLabel } from "@/lib/quran-text";
import { getReaderPage, pageHolds, placeAnchor, shownAt, subscribeReaderPage } from "@/lib/reader-page";
import { comparePlaces, parsePlayKey, reciterName, recitersOf, recordingFor, type Place, type ReciterId, type Span } from "@/lib/reciters";

/** Saves the chosen reciter; what is playing goes on in the new voice. */
export function chooseReciter(reciter: ReciterId) {
  writePref(SETTINGS_KEY, JSON.stringify({ ...parseSettings(readPref(SETTINGS_KEY)), reciter }));
  reciterChanged();
}

/** Where the player begins on the screen: what is lower is under it. */
export const barTop = () => document.querySelector(".audio-bar")?.getBoundingClientRect().top ?? innerHeight;

/** Whether any of an element is on the screen, between the header and the player. */
function onScreen(el: HTMLElement | undefined) {
  if (!el) return false;
  const { top, bottom } = el.getBoundingClientRect();
  return bottom > 56 && top < barTop();
}

/** Scrolls to an ayah of the page on screen, unless all of it can be seen. */
function reveal(place: Place) {
  const el = findAnchor(placeAnchor(place));
  if (!el) return;
  const { top, bottom } = el.getBoundingClientRect();
  if (top >= 56 && bottom <= barTop() - 16) return;
  const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A row taller than the screen is read from its top.
  el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: bottom - top > innerHeight * 0.6 ? "start" : "center" });
}

/** The page of an ayah in its riwaya's mushaf, as a link to the ayah there. */
async function hrefOf(place: Place): Promise<string | null> {
  const { riwaya, surah, ayah } = shownAt(place);
  if (riwaya === "hafs") {
    const data = await load<SurahData>(surahFile(surah));
    return data.ok ? ayahHref(surah, ayah, data.data.ayahs[ayah - 1].page) : null;
  }
  const [meta, index] = await Promise.all([load<DataMeta>("/data/meta.json"), load<RiwayaIndex>(riwayaIndexFile(riwaya))]);
  if (!meta.ok || !index.ok) return null;
  // The index goes by Hafs ayah: the last one of the surah that begins in this ayah, or before it.
  const start = meta.data.surahs.slice(0, surah - 1).reduce((n, s) => n + s.ayahs, 0);
  let i = start;
  while (i + 1 < start + meta.data.surahs[surah - 1].ayahs && index.data.ayahs[i + 1] <= ayah) i++;
  return riwayaHref(riwaya, index.data.pages[i], placeAnchor(place));
}

/**
 * Keeps the reader's page with the recitation: as it goes on to an ayah of another page, the page turns
 * to it; within the page, it scrolls. A reader who has gone elsewhere (another page, or scrolled away
 * from the ayah that was being recited) is left there. While the app is out of sight (the phone locked)
 * nothing turns: the page being recited opens as the reader comes back. As with any turn, "back" does not
 * go through these pages (PageTurn).
 */
function useFollow(place: Place | undefined) {
  const router = useRouter();
  const { riwaya, surah, ayah } = place ?? {};
  const was = useRef<Place | null>(null);
  /** The page a turn was asked for from, and when: until it is gone, the reader is still following. */
  const turning = useRef<{ page: number; at: number } | null>(null);
  /** Whether the page on screen was the one being recited when the app went out of sight. */
  const followed = useRef(false);

  useEffect(() => {
    const from = was.current;
    const to = riwaya !== undefined ? { riwaya, surah: surah!, ayah: ayah! } : null;
    was.current = to;
    const page = getReaderPage();
    if (!from || !to || !page || from.riwaya !== to.riwaya || document.visibilityState !== "visible") return;
    const turn = turning.current?.page === page.page ? turning.current : null;
    if (!turn && !pageHolds(page, from)) return;
    if (pageHolds(page, to)) {
      turning.current = null;
      if (onScreen(findAnchor(placeAnchor(from)))) reveal(to);
    } else if (turn) {
      // Still not here: that turn was lost, or the recitation is further on by now.
      if (Date.now() - turn.at < 5000) return;
      turn.at = Date.now();
      void hrefOf(to).then((href) => href && getReaderPage() === page && router.replace(href));
    } else {
      turning.current = { page: page.page, at: Date.now() };
      // The pager's link: PageTurn takes the click and animates the turn.
      const rel = comparePlaces(to, from) > 0 ? "next" : "prev";
      document.querySelector<HTMLElement>(`[data-reader="${to.riwaya}"] a[rel="${rel}"]`)?.click();
    }
  }, [riwaya, surah, ayah, router]);

  useEffect(() => {
    const onVisibility = async () => {
      const page = getReaderPage();
      const now = getPlayer()?.place;
      if (document.visibilityState !== "visible") {
        followed.current = !!page && !!now && pageHolds(page, now);
        return;
      }
      if (!followed.current || !page || !now) return;
      followed.current = false;
      if (pageHolds(page, now)) return reveal(now);
      const href = await hrefOf(now);
      if (href && getReaderPage() === page) router.replace(href);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router]);
}

/** The ayahs the player recites, played alone or repeated, by name; null for one ayah, a whole surah, or no end set. */
function spanLabel(span: Span | null) {
  if (!span || !comparePlaces(span.from, span.to) || span.to.ayah === Infinity) return null;
  const surahs = peek<DataMeta>("/data/meta.json")?.surahs;
  if (!surahs) return null;
  const ref = ({ surah, ayah }: Place) => ({ surah: surahs[surah - 1].name, ayah: ayah || 1 });
  return recitedLabel(ref(span.from), ref(span.to));
}

const ICON = "size-9 min-[380px]:size-10 grid shrink-0 place-items-center rounded-full hover:bg-accent-soft disabled:opacity-40";

/**
 * The recitation's bar, at the bottom of the reader's pages, and of every page while something plays
 * (src/lib/player.ts). Its button plays the page on screen from its top, surah after surah (and names the
 * surah, when the page opens with one), or goes on
 * with an ayah of that page that was paused. Then it shows the ayah (or the ayahs played alone or repeated,
 * and which of them it is at), the ayahs before and after, the reciter, a button that leaves them for the
 * top of the page on screen, the options (<PlayOptions>), and close; on phones, in two rows. It also marks the ayah in the reader and turns the pages with it. On phones, in the
 * page view, it comes and goes with the reader's other bars (ReaderChrome, globals.css).
 */
export function AudioPlayer() {
  const player = useSyncExternalStore(subscribePlayer, getPlayer, () => null);
  const page = useSyncExternalStore(subscribeReaderPage, getReaderPage, () => null);
  const settings = parseSettings(useSyncExternalStore(subscribePrefs, () => readPref(SETTINGS_KEY), () => null));
  const options = useSyncExternalStore(subscribePlayer, getPlayerOptions, getPlayerOptions);
  useFollow(player?.place);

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

  // The page to play from its top. Not a Hafs page about to give way to another riwaya's (RiwayaRedirect).
  const top = page && (page.first.riwaya !== "hafs" || settings.riwaya === "hafs") && recordingFor(settings.reciter, page.first.riwaya) ? page : null;
  const paused = player?.status === "paused";
  /** What the bar is about: the ayah being recited, unless it is paused and the reader is at another page. */
  const now = player && !(paused && top && !pageHolds(top, player.place)) ? player : null;
  const open = !!player || !!top;

  const reciting = !!now;

  // Room for the bar (--audio-h and --bottom-bar in globals.css).
  useLayoutEffect(() => {
    if (!open) return;
    document.documentElement.dataset.audio = reciting ? "now" : "";
    return () => {
      delete document.documentElement.dataset.audio;
    };
  }, [open, reciting]);

  const riwaya = now?.place.riwaya ?? top?.first.riwaya;
  if (!riwaya) return null;
  const reciters = recitersOf(riwaya);
  const reciter = (now?.recording ?? recordingFor(settings.reciter, riwaya)!).reciter;
  const playing = !!now && !paused;
  const fromTop = top?.opens ? `ابدأ التلاوة من سورة ${top.opens}` : `استماع من أول الصفحة ${arNum(top?.page ?? 0)}`;
  const label = playing ? "إيقاف مؤقت" : now ? "متابعة التلاوة" : top?.opens ? fromTop : "استماع من أول الصفحة";
  const playTop = () => {
    changeRepeat(null);
    void play(top!.first);
    reveal(top!.first);
  };
  const span = now && spanLabel(options.only ?? options.repeat);
  /** Which of those ayahs it is at. */
  const ayah = span ? (now.place.ayah ? `الآية ${arNum(now.place.ayah)}` : "البسملة") : undefined;
  const progress = now && options.repeat ? repeatLabel(options.repeat, options.count, ayah) : ayah;
  return (
    <section className="audio-bar" aria-label="التلاوة">
      {/* The ayah being recited, in the reader's page (its lines, or its row): marked by its anchor, so
          the mark is right on every page as it turns. */}
      {player && player.place.ayah > 0 && (
        <style>{`[data-reader="${player.place.riwaya}"] [data-anchor="${placeAnchor(player.place)}"]{background-color:var(--playing);border-radius:.375rem}`}</style>
      )}
      {player && settings.words && <WordHighlight />}
      <div className={`mx-auto flex h-(--audio-h) max-w-4xl items-center gap-0.5 px-1.5 min-[380px]:gap-1 sm:gap-2 sm:px-4 ${now ? "max-sm:flex-wrap max-sm:content-center max-sm:gap-y-0" : ""}`}>
        {now && (
          <button type="button" className={ICON} onClick={() => step(-1)} disabled={!now.before} aria-label="الآية السابقة" title="الآية السابقة">
            <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
              <path d="M6 5v14l10-7zM17 5h2v14h-2z" />
            </svg>
          </button>
        )}
        <button
          type="button"
          className={`${ICON} bg-accent text-surface hover:bg-accent`}
          onPointerDown={() => preparePlay(riwaya)}
          onClick={now ? toggle : playTop}
          aria-label={label}
          title={label}
          data-status={now?.status ?? "idle"}
        >
          <svg viewBox="0 0 24 24" className={`size-5 ${now?.status === "loading" ? "animate-pulse motion-reduce:animate-none" : ""}`} fill="currentColor" aria-hidden>
            {playing ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <path d="M8 5v14l11-7z" />}
          </svg>
        </button>
        {now && (
          <button type="button" className={ICON} onClick={() => step(1)} disabled={!now.after} aria-label="الآية التالية" title="الآية التالية">
            <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
              <path d="M18 5v14L8 12zM5 5h2v14H5z" />
            </svg>
          </button>
        )}
        <div className={`min-w-0 flex-1 text-sm ${now ? "max-sm:order-first max-sm:basis-full max-sm:px-2" : ""}`}>
          <p className="truncate font-bold" data-now={now ? `${now.place.riwaya}:${now.place.surah}:${now.place.ayah}` : undefined}>
            {now ? (span ?? now.title) : fromTop}
          </p>
          <div className="flex items-center gap-2">
            {progress && <span className="shrink-0 text-xs text-accent" data-progress>{progress}</span>}
            {reciters.length > 1 ? (
              <ReciterPicker riwaya={riwaya} value={reciter} variant="inline" />
            ) : (
              <p className="truncate text-xs text-muted">{reciterName(reciter)}</p>
            )}
          </div>
        </div>
        {now && <span className="flex-1 sm:hidden" />}
        {now && top && (
          <button type="button" className={ICON} onClick={playTop} aria-label={fromTop} title={fromTop} data-from-top>
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 4v5h5M4.6 9a8 8 0 1 1-.6 4" />
            </svg>
          </button>
        )}
        <PlayOptions riwaya={riwaya} now={now} page={top} />
        {player && (
          <button type="button" className={ICON} onClick={stop} aria-label="إنهاء التلاوة" title="إنهاء التلاوة">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>
    </section>
  );
}
