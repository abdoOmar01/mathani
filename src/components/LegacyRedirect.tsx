"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

interface Props {
  /** Mushaf page of each ayah the old URL could point at, keyed by its anchor (s2a255). */
  pages: Record<string, number>;
  /** Where the old URL goes without a known fragment. */
  fallback: string;
  /** Old surah URLs name an ayah without its surah (#a255). */
  surah?: number;
}

/**
 * Old reading URLs (/surah/2#a255, /juz/30#s78a5) from bookmarks and saved reading positions:
 * sends the reader to the same place on its mushaf page. The fragment never reaches the server,
 * so the static page carries the pages it can lead to.
 */
export function LegacyRedirect({ pages, fallback, surah }: Props) {
  const router = useRouter();
  useEffect(() => {
    let anchor = decodeURIComponent(location.hash.slice(1));
    if (surah && /^a\d+$/.test(anchor)) anchor = `s${surah}${anchor}`;
    router.replace(pages[anchor] ? `/page/${pages[anchor]}#${anchor}` : fallback);
  }, [router, pages, fallback, surah]);
  return (
    <p className="text-center text-muted py-10">
      <Link href={fallback} replace className="text-accent hover:underline">
        جارٍ الانتقال…
      </Link>
    </p>
  );
}
