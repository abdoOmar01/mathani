"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { findAnchor, topAnchor } from "@/components/ScrollToHash";
import { load, riwayaHref, riwayaIndexFile, type DataMeta, type RiwayaIndex, type RiwayaPage, type RiwayaPageWord } from "@/lib/ayah-data";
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

/** Where a Hafs ayah is in a riwaya's mushaf (its index file), as a link to its page there. */
async function riwayaPlace(riwaya: string, surah: number, id: number, toAyah: boolean) {
  const index = await load<RiwayaIndex>(riwayaIndexFile(riwaya));
  if (!index.ok) return null;
  const own = index.data.ayahs[id - 1];
  return riwayaHref(riwaya, index.data.pages[id - 1], toAyah && own ? ayahAnchor(surah, own) : undefined);
}

const setRiwaya = (riwaya: RiwayaKey) => {
  const next = { ...parseSettings(readPref(SETTINGS_KEY)), riwaya };
  applySettings(next);
  writePref(SETTINGS_KEY, JSON.stringify(next));
};

/**
 * The whole reader follows the riwaya chosen in the reading settings: on a Hafs mushaf page
 * (/page/N, kept for Hafs, for links and for search results), with another riwaya chosen, opens that
 * riwaya's own mushaf at the same place instead (/riwaya/?r=…&p=…#s2a<its own number>). The Hafs page
 * is hidden meanwhile (:root[data-riwaya] .hafs-reader in globals.css, set before the first paint).
 */
export function RiwayaRedirect() {
  const riwaya = useRiwaya();
  const pathname = usePathname();
  const router = useRouter();
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (riwaya === "hafs") return;
    if (!/^\/page\/\d+/.test(pathname)) return;
    let live = true;
    (async () => {
      // The ayah the link was to (#s2a255), or the surah (#s2), or else the page's first ayah.
      const hash = /^s(\d+)(?:a(\d+))?$/.exec(decodeURIComponent(location.hash.slice(1)));
      const first = /^s(\d+)a(\d+)$/.exec(document.querySelector<HTMLElement>('.hafs-reader .view-ayahs [data-anchor*="a"]')?.dataset.anchor ?? "");
      const at = hash ?? first;
      const meta = await load<DataMeta>(META);
      if (!live) return;
      if (!at || !meta.ok) return setFailed(pathname);
      const surah = Number(at[1]);
      const href = await riwayaPlace(riwaya, surah, ayahId(meta.data, surah, Number(at[2] ?? 1)), !!(hash && hash[2]));
      if (!live) return;
      if (!href) return setFailed(pathname);
      router.replace(hash && !hash[2] ? `${href}#s${surah}` : href);
    })();
    return () => {
      live = false;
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
 * place in its mushaf: the ayah at the top of the screen, as its Hafs ayah. A page opened from a link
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
    if (chosen === "hafs") {
      router.push(`/page/${page.hafs[id][0]}#${ayahAnchor(surah, hafsAyah)}`);
      return;
    }
    let live = true;
    riwayaPlace(chosen, surah, id, true).then((href) => {
      if (live && href) router.push(href);
    });
    return () => {
      live = false;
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
      .then((h) => live && setHref({ key, href: h }));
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
