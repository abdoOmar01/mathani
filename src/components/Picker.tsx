"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { markPopupClosed, placeList } from "@/lib/popover";
import { fold } from "@/lib/search";

export interface PickerOption<T extends string> {
  value: T;
  title: string;
  /** A second line under the title. */
  sub?: string;
  /** A short mark at the end of the row. */
  badge?: string;
}

/**
 * A button that opens a list to choose from, in place of the browser's own <select>: its rows have a
 * second line and a badge, and it looks the same everywhere. The list is a popover by the button
 * (placeList), inside its parent, so opening one in the settings leaves the settings open.
 *
 * Keyboard, as a select: ↓ ↑ Enter or Space open it; then the arrows, Home and End move, typing goes to
 * the next title that starts so, Enter or Space choose, Escape and Tab close. With `filter`, a field
 * above the list keeps the rows that match what is typed.
 */
export function Picker<T extends string>({
  label,
  value,
  options,
  onChange,
  variant = "field",
  filter,
}: {
  label: string;
  value: T;
  options: readonly PickerOption<T>[];
  onChange: (value: T) => void;
  /** "field": a bordered field; "inline": small text, as in the recitation's bar. */
  variant?: "field" | "inline";
  filter?: { placeholder: string; matcher: (query: string) => (option: PickerOption<T>) => boolean };
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const typed = useRef({ text: "", at: 0 });
  /** Opened from the keyboard, or with a mouse: the filter's field takes the focus (on a phone, it would bring up the keyboard). */
  const typing = useRef(true);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const shown = filter && query ? options.filter(filter.matcher(query)) : options;
  const chosen = options.find((o) => o.value === value);

  // Beside its button, wherever that goes (the page scrolls, the phone's keyboard opens).
  useEffect(() => {
    if (!open) return;
    const place = (e: Event) => {
      if (e.type === "scroll" && box.current?.contains(e.target as Node)) return;
      if (box.current && button.current) placeList(box.current, button.current.getBoundingClientRect());
    };
    window.addEventListener("scroll", place, { passive: true, capture: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
    };
  }, [open]);

  const goTo = (i: number) => {
    setActive(i);
    list.current?.children[i]?.scrollIntoView({ block: "nearest" });
  };
  const choose = (o: PickerOption<T> | undefined) => {
    if (!o) return;
    box.current?.hidePopover();
    if (o.value !== value) onChange(o.value);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const last = shown.length - 1;
    const inField = e.target === field.current;
    if (e.key === "Tab") return box.current?.hidePopover();
    if (e.key === "Enter" || (e.key === " " && !inField)) {
      e.preventDefault();
      return choose(shown[active]);
    }
    const to = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
      PageDown: Math.min(active + 8, last),
      PageUp: Math.max(active - 8, 0),
      ...(inField ? {} : { Home: 0, End: last }),
    }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      return goTo(to);
    }
    if (inField || e.key.length !== 1) return;
    // Typing: the letters of a title's start, one after the other.
    const now = e.timeStamp;
    typed.current = { text: (now - typed.current.at < 800 ? typed.current.text : "") + fold(e.key), at: now };
    const { text } = typed.current;
    const from = text.length === 1 ? active + 1 : active;
    const i = shown.map((_, k) => (from + k) % shown.length).find((k) => fold(shown[k].title).startsWith(text));
    if (i !== undefined) goTo(i);
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={`${id}-box`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${chosen?.title ?? ""}`}
        onPointerDown={(e) => {
          typing.current = e.pointerType === "mouse";
        }}
        onKeyDown={(e) => {
          typing.current = true;
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          box.current?.showPopover();
        }}
        className={`picker picker-${variant}`}
      >
        <span className="picker-value">
          <span className="truncate">{chosen?.title}</span>
          {variant === "field" && chosen?.sub && <span className="truncate text-xs text-muted">{chosen.sub}</span>}
        </span>
        <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div
        ref={box}
        id={`${id}-box`}
        popover="auto"
        className="picker-box"
        onBeforeToggle={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.newState === "closed") {
            // Back to the button, for the keyboard.
            if (e.currentTarget.contains(document.activeElement)) button.current?.focus({ preventScroll: true });
            return markPopupClosed();
          }
          placeList(e.currentTarget, button.current!.getBoundingClientRect());
          setQuery("");
          setActive(Math.max(options.findIndex((o) => o.value === value), 0));
          setOpen(true);
        }}
        onToggle={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.newState === "closed") return setOpen(false);
          list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "center" });
          (typing.current && field.current ? field.current : list.current)?.focus({ preventScroll: true });
        }}
        onKeyDown={onKeyDown}
      >
        {/* The rows are there only while it is open: the settings are on every exported page. */}
        {open && filter && (
          <input
            ref={field}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder={filter.placeholder}
            aria-label={filter.placeholder}
            aria-controls={`${id}-list`}
            aria-activedescendant={shown[active] && `${id}-${active}`}
            className="picker-filter"
          />
        )}
        {open && (
          <ul
            ref={list}
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            aria-activedescendant={shown[active] && `${id}-${active}`}
            tabIndex={-1}
            className="picker-list"
          >
            {shown.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={o.value === value}
                data-active={i === active ? "" : undefined}
                onPointerMove={(e) => e.pointerType === "mouse" && i !== active && setActive(i)}
                onClick={() => choose(o)}
                className="picker-option"
              >
                <svg viewBox="0 0 24 24" className="picker-check size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                  <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{o.title}</span>
                  {o.sub && <span className="block truncate text-xs text-muted">{o.sub}</span>}
                </span>
                {o.badge && <span className="picker-badge">{o.badge}</span>}
              </li>
            ))}
          </ul>
        )}
        {open && !shown.length && <p className="px-3 py-4 text-center text-sm text-muted">لا نتيجة</p>}
      </div>
    </>
  );
}
