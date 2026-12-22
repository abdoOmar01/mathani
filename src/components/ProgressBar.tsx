/** How much of something is done (`part`, 0 to 1): a thin rounded bar, filling from the right. */
export function ProgressBar({ part, label, className = "" }: { part: number; label: string; className?: string }) {
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.floor(part * 100)}
      className={`relative block h-1.5 overflow-hidden rounded-full bg-accent-soft ${className}`}
    >
      {/* No transition: each step of a download would start it again, and the bar would fall far behind. */}
      <span className="absolute inset-y-0 start-0 rounded-full bg-accent" style={{ width: `${part * 100}%` }} />
    </span>
  );
}
