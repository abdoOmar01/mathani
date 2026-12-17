import type { ReactNode } from "react";

/** Eight-pointed star (two overlapping squares) centred on (cx, cy). */
function Star({ cx, cy, r, className }: { cx: number; cy: number; r: number; className?: string }) {
  const sq = (rot: number) => (
    <rect x={cx - r} y={cy - r} width={2 * r} height={2 * r} transform={`rotate(${rot} ${cx} ${cy})`} />
  );
  return (
    <g className={className}>
      {sq(0)}
      {sq(45)}
    </g>
  );
}

/** A corner medallion: star, ring and a small rosette, as in the corners of the printed opening pages. */
function Corner({ at }: { at: "tr" | "tl" | "br" | "bl" }) {
  return (
    <svg viewBox="0 0 60 60" className={`of-corner of-corner-${at}`}>
      <Star cx={30} cy={30} r={19} className="of-corner-star" />
      <circle className="of-corner-ring" cx={30} cy={30} r={14} />
      <Star cx={30} cy={30} r={7} className="of-corner-inner" />
    </svg>
  );
}

// The panel holding the text: a tall field whose top and bottom rise to an onion-dome point, like
// the central panel of the first two pages of the Madinah mushaf. Drawn on a 100×100 grid and
// stretched to the panel's box (the strokes keep their width).
const panel = (i: number) => {
  // i: inset, for the inner rule
  const t = 15 + i;
  const b = 85 - i;
  const l = i * 0.8;
  const r = 100 - i * 0.8;
  return (
    `M${l} ${t}C${l} ${t - 6} ${28 + i} ${t - 6} ${38 + i * 0.6} ${t - 9}C${45 + i * 0.3} ${t - 11} ${48} ${t - 13} 50 ${i}` +
    `C52 ${t - 13} ${55 - i * 0.3} ${t - 11} ${62 - i * 0.6} ${t - 9}C${72 - i} ${t - 6} ${r} ${t - 6} ${r} ${t}` +
    `L${r} ${b}C${r} ${b + 6} ${72 - i} ${b + 6} ${62 - i * 0.6} ${b + 9}C${55 - i * 0.3} ${b + 11} 52 ${b + 13} 50 ${100 - i}` +
    `C48 ${b + 13} ${45 + i * 0.3} ${b + 11} ${38 + i * 0.6} ${b + 9}C${28 + i} ${b + 6} ${l} ${b + 6} ${l} ${b}Z`
  );
};

/**
 * The decorated frame of the mushaf's first two pages (al-Fatiha and the opening of al-Baqara):
 * a gilded border of star lattice with corner medallions around a central panel with onion-dome
 * ends, the text centred in it. Colours come from the theme (globals.css, "Opening pages"), so it
 * works in dark mode; the decoration is hidden from screen readers.
 */
export function OpeningFrame({ page, children }: { page: number; children: ReactNode }) {
  const pattern = `of-lattice-${page}`;
  return (
    <div className="opening-frame" data-opening={page}>
      <div className="of-decor" aria-hidden>
        <svg className="of-field" width="100%" height="100%">
          <defs>
            <pattern id={pattern} width="26" height="26" patternUnits="userSpaceOnUse">
              <Star cx={13} cy={13} r={6} className="of-lattice-star" />
              <path className="of-lattice-lozenge" d="M0 -3l3 3l-3 3l-3 -3zM26 -3l3 3l-3 3l-3 -3zM0 23l3 3l-3 3l-3 -3zM26 23l3 3l-3 3l-3 -3z" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${pattern})`} />
        </svg>
        <svg className="of-panel" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="of-panel-band" d={panel(0)} vectorEffect="non-scaling-stroke" />
          <path className="of-panel-field" d={panel(2.2)} vectorEffect="non-scaling-stroke" />
        </svg>
        <Corner at="tr" />
        <Corner at="tl" />
        <Corner at="br" />
        <Corner at="bl" />
      </div>
      <div className="of-text">{children}</div>
    </div>
  );
}
