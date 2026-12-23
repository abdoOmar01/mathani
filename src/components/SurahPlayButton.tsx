"use client";

import { useSyncExternalStore } from "react";
import { getPlayer, isSurahOf, subscribePlayer, toggleSurah } from "@/lib/player";
import { parsePlayKey } from "@/lib/reciters";

/**
 * The listen button on a surah's title (SurahBanner): plays the surah and stops at its end. While the surah
 * is being recited, from here or from the bar, it is a pause button, filled, with a ring going out from it.
 * AudioPlayer loads what it needs as the finger touches it (data-play).
 */
export function SurahPlayButton({ play, name }: { play: string; name: string }) {
  const place = parsePlayKey(play)!;
  const playing = useSyncExternalStore(
    subscribePlayer,
    () => {
      const player = getPlayer();
      return isSurahOf(player, place) && player?.status !== "paused";
    },
    () => false,
  );
  const label = playing ? `إيقاف مؤقت: ${name}` : `استماع إلى ${name}`;
  return (
    <button type="button" className="surah-play" data-play={play} data-playing={playing ? "" : undefined} onClick={() => toggleSurah(place)} aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        {playing ? <path d="M8 7h3v10H8zM13 7h3v10h-3z" /> : <path d="M9 6.5v11l9-5.5z" />}
      </svg>
    </button>
  );
}
