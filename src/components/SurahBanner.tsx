import Link from "next/link";
import { arNum, revelationLabel } from "@/lib/quran-text";
import type { Surah } from "@/lib/db";

// Drawn on a 884×100 grid: the proportions of one mushaf line (19 em wide, 2.15 em high; see
// .mushaf-line), so in the mushaf view the banner fills its line exactly.
const W = 884;
const H = 100;
const CX = W / 2;
const CY = H / 2;

/** Eight-pointed star (two overlapping squares), as in the medallions of a printed mushaf. */
function Star({ cx, r }: { cx: number; r: number }) {
  const sq = (rot: number) => (
    <rect x={cx - r} y={CY - r} width={2 * r} height={2 * r} transform={`rotate(${rot} ${cx} ${CY})`} />
  );
  return (
    <g className="sb-star">
      {sq(0)}
      {sq(45)}
    </g>
  );
}

/** A row of small lozenges between the medallion and the central cartouche. */
function Lozenges({ from, to }: { from: number; to: number }) {
  const step = 17;
  const xs: number[] = [];
  for (let x = Math.min(from, to); x <= Math.max(from, to); x += step) xs.push(x);
  return (
    <g className="sb-lozenge">
      {xs.map((x) => (
        <path key={x} d={`M${x} ${CY - 7}l7 7l-7 7l-7 -7z`} />
      ))}
    </g>
  );
}

// The cartouche: a long panel with lobed ends.
const HW = 205; // half width of the straight part
const HH = 33; // half height
const lobe = (d: number) =>
  `M${CX - HW} ${CY - HH + d}H${CX + HW}` +
  `C${CX + HW + 22} ${CY - HH + d} ${CX + HW + 30 - d} ${CY - 14} ${CX + HW + 38 - d} ${CY}` +
  `C${CX + HW + 30 - d} ${CY + 14} ${CX + HW + 22} ${CY + HH - d} ${CX + HW} ${CY + HH - d}` +
  `H${CX - HW}` +
  `C${CX - HW - 22} ${CY + HH - d} ${CX - HW - 30 + d} ${CY + 14} ${CX - HW - 38 + d} ${CY}` +
  `C${CX - HW - 30 + d} ${CY - 14} ${CX - HW - 22} ${CY - HH + d} ${CX - HW} ${CY - HH + d}Z`;

interface Props {
  surah: Surah;
  /** "line": one line of a mushaf page; "heading": the title of a surah or juz section. */
  variant: "line" | "heading";
  as?: "h1" | "h2";
  /** Makes the banner a link. */
  href?: string;
  /** Adds a listen button for the surah: its first ayah (playKey in src/lib/reciters.ts). */
  play?: string;
}

/**
 * The surah title in a decorated frame like the printed Madinah mushaf: a gilded band with the
 * name in a lobed cartouche, and star medallions giving the number of ayahs and where it was
 * revealed. Colours come from the theme, so it works in dark mode.
 */
export function SurahBanner({ surah, variant, as: Tag = "h2", href, play }: Props) {
  const name = `سورة ${surah.name_ar}`;
  const svg = (
    <svg viewBox={`0 0 ${W} ${H}`} className="surah-banner-svg" aria-hidden>
      {/* band */}
      <rect className="sb-band" x="3" y="9" width={W - 6} height={H - 18} rx="10" />
      <rect className="sb-rule" x="11" y="16" width={W - 22} height={H - 32} rx="6" />
      {!play && <Lozenges from={110} to={CX - HW - 52} />}
      <Lozenges from={CX + HW + 52} to={W - 110} />
      {/* medallions: ayah count at the start (right), Meccan/Medinan at the end (left) */}
      {[W - 62, 62].map((cx, i) => (
        <g key={cx}>
          <Star cx={cx} r={33} />
          <circle className="sb-medallion" cx={cx} cy={CY} r={27} />
          <text className="sb-small" x={cx} y={CY} dominantBaseline="central" textAnchor="middle">
            {i === 0 ? `${arNum(surah.ayah_count)} آية` : revelationLabel(surah.revelation_type)}
          </text>
        </g>
      ))}
      {/* cartouche */}
      <path className="sb-cartouche" d={lobe(0)} />
      <path className="sb-rule" d={lobe(6)} />
      <text className="sb-name" x={CX} y={CY + 2} dominantBaseline="central" textAnchor="middle">
        {name}
      </text>
    </svg>
  );
  return (
    <Tag className={`surah-banner surah-banner-${variant}`}>
      {/* In the band, in place of its lozenges; the click is AyahActionsHandler's. */}
      {play && (
        <button type="button" className="surah-play" data-ayah-action="play" data-play={play} aria-label={`استماع إلى ${name}`} title={`استماع إلى ${name}`}>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M9 6.5v11l9-5.5z" />
          </svg>
        </button>
      )}
      {href ? (
        <Link href={href} aria-label={name}>
          {svg}
        </Link>
      ) : (
        <>
          <span className="sr-only">{name}</span>
          {svg}
        </>
      )}
    </Tag>
  );
}
