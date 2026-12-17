"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { chunksFor, load, pickPassage, tafsirFile, type ChunkRef, type Passage, type TafsirChunk } from "@/lib/ayah-data";
import { arNum } from "@/lib/quran-text";

export interface TafsirTab {
  id: string;
  short: string; // the tab's label, e.g. «السعدي»
  title: string;
  author: string;
}

const STORAGE_KEY = "preferred-tafsir";

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};

type State = { status: "loading" } | { status: "error" } | { status: "done"; passage?: Passage };

/** Loads the passage of one tafsir on an ayah: only the chunk files that may hold it. */
function usePassage(id: string, surah: number, ayah: number, refs: ChunkRef[] | undefined, attempt: number): State {
  const [state, setState] = useState<{ key: string; state: State }>({ key: "", state: { status: "loading" } });
  const key = `${id}:${surah}:${ayah}:${attempt}`;
  useEffect(() => {
    let live = true;
    Promise.all(chunksFor(refs, ayah).map(([, , chunk]) => load<TafsirChunk>(tafsirFile(id, surah, chunk)))).then((files) => {
      if (!live) return;
      if (files.some((f) => !f.ok)) return setState({ key, state: { status: "error" } });
      const passages = files.flatMap((f) => (f.ok ? f.data.passages : []));
      setState({ key, state: { status: "done", passage: pickPassage(passages, ayah) } });
    });
    return () => {
      live = false;
    };
  }, [key, id, surah, ayah, refs]);
  return state.key === key ? state.state : { status: "loading" };
}

/**
 * The tafsir of one ayah, a tab per book. Only the chosen book's passage is downloaded (the
 * other tabs load when chosen); the reader's choice is remembered across ayahs and visits.
 */
export function TafsirPanel({
  tabs,
  surah,
  ayah,
  refs,
}: {
  tabs: TafsirTab[];
  surah: number;
  ayah: number;
  refs: Record<string, ChunkRef[]>;
}) {
  const saved = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(STORAGE_KEY),
    () => null,
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const baseId = useId();
  const list = useRef<HTMLDivElement>(null);

  const choose = (id: string) => {
    setPicked(id);
    localStorage.setItem(STORAGE_KEY, id);
  };

  const active = picked ?? saved;
  const current = tabs.find((t) => t.id === active) ?? tabs[0];
  const state = usePassage(current?.id ?? "", surah, ayah, current && refs[current.id], attempt);
  if (!current) return <p className="text-muted">لا يوجد تفسير لهذه الآية في المصادر المتاحة.</p>;

  // Tabs pattern: one tab stop; arrows move along the row (in reading order: ← is the next tab
  // in Arabic), Home / End go to the ends, and the tab reached is selected.
  const onKeyDown = (e: KeyboardEvent) => {
    const i = tabs.indexOf(current);
    const to = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const t = tabs[(to + tabs.length) % tabs.length];
    choose(t.id);
    list.current?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(t.id)}"]`)?.focus();
  };

  return (
    <div>
      {/* One row however narrow the screen: short names, the full title below. */}
      <div
        ref={list}
        role="tablist"
        aria-label="كتب التفسير"
        className="grid gap-1 rounded-xl bg-background p-1 mb-3"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
        onKeyDown={onKeyDown}
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`${baseId}-tab-${t.id}`}
            data-tab={t.id}
            tabIndex={t.id === current.id ? 0 : -1}
            aria-selected={t.id === current.id}
            aria-controls={`${baseId}-panel`}
            title={t.title}
            onClick={() => choose(t.id)}
            className={`truncate rounded-lg px-2 py-1.5 text-sm transition-colors ${
              t.id === current.id ? "bg-surface text-accent shadow font-bold" : "text-muted hover:text-foreground"
            }`}
          >
            {t.short}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        tabIndex={0}
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-tab-${current.id}`}
        aria-busy={state.status === "loading"}
      >
        <p className="text-xs text-muted mb-3">
          <span className="font-bold text-foreground">{current.title}</span> · {current.author}
          {state.status === "done" &&
            state.passage &&
            state.passage[1] > state.passage[0] &&
            ` · هذا الموضع يفسّر الآيات ${arNum(state.passage[0])}–${arNum(state.passage[1])} معًا`}
        </p>
        {state.status === "loading" && <p className="tafsir-loading text-sm text-muted">جارٍ تحميل التفسير…</p>}
        {state.status === "error" && (
          <p className="text-sm">
            تعذّر تحميل التفسير. تحقّق من الاتصال ثم{" "}
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="text-accent underline">
              أعد المحاولة
            </button>
            .
          </p>
        )}
        {state.status === "done" &&
          (state.passage ? (
            // Sanitized at build time (pipeline/build-db.ts).
            <div className="tafsir" dangerouslySetInnerHTML={{ __html: state.passage[2] }} />
          ) : (
            <p className="text-sm text-muted">لا يوجد في هذا الكتاب موضع يفسّر هذه الآية.</p>
          ))}
      </div>
    </div>
  );
}
