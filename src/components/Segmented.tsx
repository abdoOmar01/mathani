"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";

/**
 * A row (or grid) of choices, one of which is on: a radio group. One tab stop, the chosen one; the
 * arrows choose the next or the one before (← is the next in Arabic), Home and End the first and last.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  itemClass,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, ReactNode])[];
  onChange: (value: T) => void;
  className: string;
  itemClass: (on: boolean) => string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    const at = options.findIndex(([v]) => v === value);
    const to = { ArrowLeft: at + 1, ArrowDown: at + 1, ArrowRight: at - 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const i = (to + options.length) % options.length;
    onChange(options[i][0]);
    (box.current?.children[i] as HTMLElement | undefined)?.focus();
  };
  return (
    <div ref={box} role="radiogroup" aria-label={label} className={className} onKeyDown={onKeyDown}>
      {options.map(([v, content]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={v === value}
          tabIndex={v === value ? 0 : -1}
          onClick={() => v !== value && onChange(v)}
          className={itemClass(v === value)}
        >
          {content}
        </button>
      ))}
    </div>
  );
}
