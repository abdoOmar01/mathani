// Plain server-rendered buttons; clicks are handled by <AyahActionsHandler> in the root layout.

/** A place the bookmark button saves (see src/lib/saved.ts). */
export interface BookmarkPlace {
  key: string; // "2:255" or "p50"
  label: string; // as listed among the saved places
  href: string; // where it opens in the reader
}

/** The bookmark button of an ayah or a page; AyahActionsHandler marks it data-saved when saved. */
export function BookmarkButton({ place, className }: { place: BookmarkPlace; className: string }) {
  return (
    <button
      type="button"
      data-ayah-action="bookmark"
      data-key={place.key}
      data-label={place.label}
      data-href={place.href}
      aria-pressed="false"
      className={`bookmark-btn ${className}`}
    >
      <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
        <path d="M6 3h12v18l-6-4.5L6 21z" />
      </svg>
      <span className="if-unsaved">حفظ</span>
      <span className="if-saved">محفوظة</span>
    </button>
  );
}

/**
 * Server-safe markup for the listen, copy, share and bookmark buttons of one ayah. `play` names the
 * ayah to recite from (playKey in src/lib/reciters.ts); left out where the riwaya has no recording.
 */
export function AyahActionButtons({
  target,
  refLabel,
  href,
  bookmark,
  play,
}: {
  target: string;
  refLabel: string;
  href: string;
  bookmark?: BookmarkPlace;
  play?: string;
}) {
  const cls = "ayah-action rounded-full border border-border px-3 py-1 hover:border-accent hover:text-accent";
  return (
    <>
      {play && (
        <button type="button" data-ayah-action="play" data-play={play} className={`${cls} inline-flex items-center gap-1`}>
          <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" aria-hidden>
            <path d="M8 5v14l11-7z" />
          </svg>
          استماع
        </button>
      )}
      <button type="button" data-ayah-action="copy" data-target={target} data-ref={refLabel} data-href={href} className={cls}>
        نسخ
      </button>
      <button type="button" data-ayah-action="share" data-target={target} data-ref={refLabel} data-href={href} className={cls}>
        مشاركة
      </button>
      {bookmark && <BookmarkButton place={bookmark} className={`${cls} inline-flex items-center gap-1`} />}
    </>
  );
}
