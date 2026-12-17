// The «مثاني» mark ("pairs"): the eight-pointed star drawn as its two squares, one in the text
// colour and one in gold, as in the app icon (public/icon.svg). Follows the light/dark theme.
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="-200 -200 400 400" className={className} aria-hidden="true" focusable="false">
      <g fill="none" strokeWidth="30" strokeLinejoin="round">
        <rect x="-130" y="-130" width="260" height="260" stroke="currentColor" />
        <rect x="-130" y="-130" width="260" height="260" transform="rotate(45)" stroke="var(--gold)" />
        <circle r="46" fill="currentColor" stroke="none" />
      </g>
    </svg>
  );
}
