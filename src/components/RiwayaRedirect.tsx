"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { animateSwap } from "@/components/PageTurn";
import { findAnchor, topAnchor } from "@/components/ScrollToHash";
import {
  load,
  riwayaHref,
  riwayaIndexFile,
  riwayaNavFile,
  riwayaPageFile,
  type DataMeta,
  type RiwayaIndex,
  type RiwayaPage,
  type RiwayaPageWord,
} from "@/lib/ayah-data";
import { RIWAYAT, SETTINGS_KEY, applySettings, parseSettings, readPref, subscribePrefs, writePref, type RiwayaKey } from "@/lib/prefs";
import { ayahAnchor } from "@/lib/quran-text";

const META = "/data/meta.json";

/** The riwaya chosen in the reading settings ("hafs" by default, and before hydration). */
export function useRiwaya(): RiwayaKey {
  return useSyncExternalStore(subscribePrefs, () => parseSettings(readPref(SETTINGS_KEY)).riwaya, () => "hafs");
}

/** The id of an ayah (ayahs.id: its place in the Quran, from 1), from the surahs' ayah counts. */
function ayahId(meta: DataMeta, surah: number, ayah: number) {
  let id = ayah;
  for (let s = 1; s < surah; s++) id += meta.surahs[s - 1].ayahs;
  return id;
}

/** Where a Hafs ayah is in a riwaya's mushaf (its index file): its page there, and a link to it. */
async function riwayaPlace(riwaya: string, surah: number, id: number, toAyah: boolean) {
  const index = await load<RiwayaIndex>(riwayaIndexFile(riwaya));
  if (!index.ok) return null;
  const own = index.data.ayahs[id - 1];
  const page = index.data.pages[id - 1];
  return { page, href: riwayaHref(riwaya, page, toAyah && own ? ayahAnchor(surah, own) : undefined) };
}

/** Loads the font a CSS custom property names (a next/font family list), so text in it draws at once. */
async function loadFont(variable: string) {
  const family = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  if (!family) return;
  try {
    await document.fonts.load(`16px ${family}`, "بسم");
  } catch {
    // an unparsable family list: the page is fitted again when the font loads (MushafFit)
  }
}

/**
 * Everything a riwaya's page needs to be drawn complete in its first frame: its data (RiwayaReader
 * reads it with peek()) and the riwaya's font, which is not preloaded. True if the data loaded.
 */
async function prepareRiwaya(riwaya: string, page: number) {
  const [data] = await Promise.all([
    Promise.all([load(riwayaPageFile(riwaya, page)), load(riwayaNavFile(riwaya)), load(META)]),
    loadFont(`--font-${riwaya}`),
  ]);
  return data.every((d) => d.ok);
}

/**
 * Opens the page in another riwaya (or in Hafs's) in place of the one being read, once `ready` (its
 * data and font) is in: until then the page being read stays, dimmed after a moment
 * (html[data-switching]) if loading takes a while, and then crossfades into the new one, fitted,
 * with nothing in between (animateSwap). `live` is false once the reader has changed the setting
 * again, or left.
 */
async function switchTo(ready: Promise<boolean>, navigate: () => void, live: () => boolean) {
  const root = document.documentElement;
  root.dataset.switching = "";
  const ok = await ready;
  if (!live()) return true;
  if (!ok) {
    delete root.dataset.switching;
    return false;
  }
  animateSwap(() => {
    delete root.dataset.switching; // after the old page's picture is taken: it fades out dimmed
    navigate();
  });
  return true;
}
const stopSwitching = () => {
  delete document.documentElement.dataset.switching;
};

/**
 * Called as the reader picks another riwaya (SettingsMenu), before it is applied: on a Hafs mushaf
 * page, keeps the page on screen (html[data-riwaya-hold]) while RiwayaRedirect loads the riwaya's,
 * rather than hiding it at once as on a page opened with another riwaya already chosen.
 */
export function holdHafsPage() {
  if (document.querySelector(".hafs-reader")) document.documentElement.dataset.riwayaHold = "";
}
const releaseHafsPage = () => {
  delete document.documentElement.dataset.riwayaHold;
};

const setRiwaya = (riwaya: RiwayaKey) => {
  const next = { ...parseSettings(readPref(SETTINGS_KEY)), riwaya };
  applySettings(next);
  writePref(SETTINGS_KEY, JSON.stringify(next));
};

/**
 * The whole reader follows the riwaya chosen in the reading settings: on a Hafs mushaf page
 * (/page/N, kept for Hafs, for links and for search results), with another riwaya chosen, opens that
 * riwaya's own mushaf at the same place instead (/riwaya/?r=…&p=…#s2a<its own number>): the ayah
 * the link was to, or at the top of the screen, or the page's first. A page opened that way is hidden
 * meanwhile (:root[data-riwaya] .hafs-reader in globals.css, set before the first paint); a page
 * being read when the setting changes stays until the riwaya's replaces it (holdHafsPage).
 */
export function RiwayaRedirect() {
  const riwaya = useRiwaya();
  const pathname = usePathname();
  const router = useRouter();
  const [failed, setFailed] = useState<string | null>(null);

  // The page held on screen is let go when the reader leaves it (for the riwaya's) or goes back to Hafs.
  useEffect(() => releaseHafsPage, []);

  useEffect(() => {
    if (riwaya === "hafs") {
      releaseHafsPage();
      return;
    }
    if (!/^\/page\/\d+/.test(pathname)) return;
    let live = true;
    const fail = () => {
      releaseHafsPage();
      setFailed(pathname);
    };
    (async () => {
      // The ayah the link was to (#s2a255), or the surah (#s2), or the ayah at the top of the screen
      // (a page being read), or else the page's first ayah.
      const hash = /^s(\d+)(?:a(\d+))?$/.exec(decodeURIComponent(location.hash.slice(1)));
      const top = /^s(\d+)a(\d+)$/.exec(topAnchor() ?? "");
      const first = /^s(\d+)a(\d+)$/.exec(document.querySelector<HTMLElement>('.hafs-reader .view-ayahs [data-anchor*="a"]')?.dataset.anchor ?? "");
      const at = hash ?? top ?? first;
      const meta = await load<DataMeta>(META);
      if (!live) return;
      if (!at || !meta.ok) return fail();
      const surah = Number(at[1]);
      const place = await riwayaPlace(riwaya, surah, ayahId(meta.data, surah, Number(at[2] ?? 1)), !!(hash ? hash[2] : top));
      if (!live) return;
      if (!place) return fail();
      const href = hash && !hash[2] ? `${place.href}#s${surah}` : place.href;
      if (!(await switchTo(prepareRiwaya(riwaya, place.page), () => router.replace(href), () => live))) fail();
    })();
    return () => {
      live = false;
      stopSwitching();
    };
  }, [riwaya, pathname, router]);

  if (riwaya === "hafs") return null;
  const name = RIWAYAT.find((r) => r.id === riwaya)?.label;
  return (
    <div className="riwaya-redirect mx-auto max-w-prose space-y-3 py-10 text-center text-sm">
      {failed === pathname ? (
        <>
          <p>تعذّر فتح مصحف {name}. تحقّق من الاتصال، أو نزّله للقراءة دون اتصال من صفحة «القراءة دون اتصال».</p>
          <button type="button" onClick={() => setRiwaya("hafs")} className="text-accent underline">
            اقرأ هذه الصفحة برواية حفص عن عاصم
          </button>
        </>
      ) : (
        <p className="text-muted">جارٍ فتح الصفحة برواية {name}…</p>
      )}
    </div>
  );
}

/**
 * On a riwaya's page: when the reader picks another riwaya in the settings (or Hafs), goes to the same
 * place in its mushaf: the ayah at the top of the screen, as its Hafs ayah. The page stays until the
 * new one has loaded, with its font, then crossfades into it (switchTo). A page opened from a link
 * stays in its riwaya whatever the setting, until the setting changes.
 */
export function RiwayaSwitch({ riwaya, page }: { riwaya: string; page: RiwayaPage }) {
  const chosen = useRiwaya();
  const router = useRouter();
  const was = useRef<RiwayaKey | null>(null);

  useEffect(() => {
    const before = was.current;
    was.current = chosen;
    if (before === null || before === chosen || chosen === riwaya) return;
    // The ayah at the top of the screen (its own number), as a word of the page.
    const at = /^s(\d+)a(\d+)$/.exec(topAnchor() ?? "");
    const word: RiwayaPageWord | undefined =
      (at && page.words.find((w) => w[1] === Number(at[1]) && w[2] === Number(at[2]))) ||
      page.words.find((w) => w[2] > 0 && findAnchor(ayahAnchor(w[1], w[2]))) ||
      page.words[0];
    const [, surah, , , id, hafsAyah] = word;
    let live = true;
    const isLive = () => live;
    if (chosen === "hafs") {
      const path = `/page/${page.hafs[id][0]}`;
      router.prefetch(path);
      // The Hafs page is prerendered: only the Quran font may still be missing (a font the reader picked).
      const ready = loadFont("--quran-font").then(() => true);
      void switchTo(ready, () => router.replace(`${path}#${ayahAnchor(surah, hafsAyah)}`), isLive);
    } else {
      riwayaPlace(chosen, surah, id, true).then((place) => {
        if (!live) return;
        // Not loaded (offline, not downloaded): go anyway, the riwaya's page says what is wrong.
        if (!place) return;
        void switchTo(prepareRiwaya(chosen, place.page), () => router.replace(place.href), isLive).then((ok) => {
          if (!ok && live) router.replace(place.href);
        });
      });
    }
    return () => {
      live = false;
      stopSwitching();
    };
  }, [chosen, riwaya, page, router]);
  return null;
}

/** On the ayah page, in another riwaya: a link to the ayah in that riwaya's own mushaf. */
export function RiwayaPageLink({ riwaya, surah, ayah }: { riwaya: string; surah: number; ayah: number }) {
  const [href, setHref] = useState<{ key: string; href: string | null } | null>(null);
  const key = `${riwaya}:${surah}:${ayah}`;
  useEffect(() => {
    let live = true;
    load<DataMeta>(META)
      .then((meta) => (meta.ok ? riwayaPlace(riwaya, surah, ayahId(meta.data, surah, ayah), true) : null))
      .then((place) => live && setHref({ key, href: place?.href ?? null }));
    return () => {
      live = false;
    };
  }, [riwaya, surah, ayah, key]);
  return href?.key === key && href.href ? (
    <Link href={href.href} className="text-accent hover:underline">
      موضعها في مصحف الرواية
    </Link>
  ) : null;
}
