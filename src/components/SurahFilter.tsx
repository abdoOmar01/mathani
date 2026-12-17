"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { surahMatcher } from "@/lib/search";

type Tab = "surahs" | "juz";

/**
 * The home page's lists: surahs and juz in two tabs, with a filter for the surahs. The lists are
 * rendered on the server and passed in; the filter only hides the rows that don't match
 * (`<li data-id data-name data-translit>`), so the page stays static. A link to /#juz (the header's
 * «الأجزاء») opens the juz tab.
 */
export function SurahFilter({ surahs, juz }: { surahs: ReactNode; juz: ReactNode }) {
  const [tab, setTab] = useState<Tab>("surahs");
  const [query, setQuery] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fromHash = () => {
      if (location.hash === "#juz") setTab("juz");
    };
    fromHash();
    // Next's <Link> changes the hash with pushState (no hashchange): watch the clicks too.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
      if (a && new URL(a.href).hash === "#juz" && new URL(a.href).pathname === location.pathname) setTab("juz");
    };
    window.addEventListener("hashchange", fromHash);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("hashchange", fromHash);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  const filter = (q: string) => {
    setQuery(q);
    const matches = surahMatcher(q);
    let n = 0;
    for (const li of list.current?.querySelectorAll<HTMLElement>("li[data-id]") ?? []) {
      const on = matches(Number(li.dataset.id), li.dataset.name ?? "", li.dataset.translit);
      li.hidden = !on;
      if (on) n++;
    }
    setCount(q.trim() ? n : null);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    // Two tabs: either arrow moves to the other one.
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const other: Tab = tab === "surahs" ? "juz" : "surahs";
    setTab(other);
    document.getElementById(`home-tab-${other}`)?.focus();
  };

  const tabBtn = (id: Tab, label: string) => (
    <button
      role="tab"
      id={`home-tab-${id}`}
      aria-selected={tab === id}
      aria-controls={`home-panel-${id}`}
      tabIndex={tab === id ? 0 : -1}
      onClick={() => setTab(id)}
      className={`rounded-lg px-4 py-1.5 text-sm ${tab === id ? "bg-surface text-accent shadow font-bold" : "text-muted hover:text-foreground"}`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="الفهرس" className="inline-flex gap-1 rounded-xl bg-accent-soft/60 p-1" onKeyDown={onKeyDown}>
          {tabBtn("surahs", "السور")}
          {tabBtn("juz", "الأجزاء")}
        </div>
        {tab === "surahs" && (
          <input
            type="search"
            value={query}
            onChange={(e) => filter(e.target.value)}
            placeholder="تصفية السور بالاسم أو الرقم"
            aria-label="تصفية السور بالاسم أو الرقم"
            className="min-w-0 flex-1 basis-48 rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
          />
        )}
      </div>
      <div ref={list} id="home-panel-surahs" role="tabpanel" aria-labelledby="home-tab-surahs" hidden={tab !== "surahs"}>
        {surahs}
        {count === 0 && <p className="py-6 text-center text-sm text-muted">لا توجد سورة بهذا الاسم أو الرقم.</p>}
      </div>
      <div id="home-panel-juz" role="tabpanel" aria-labelledby="home-tab-juz" hidden={tab !== "juz"}>
        {juz}
      </div>
    </div>
  );
}
