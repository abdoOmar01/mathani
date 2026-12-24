"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSyncStatus } from "@/components/useSyncStatus";
import { readPref, subscribePrefs } from "@/lib/prefs";
import { NOTES_KEY, parseNotes, setNote } from "@/lib/saved";

/**
 * The reader's own note on an ayah, kept on this device and listed with the bookmarks. Saved as
 * it is typed (debounced) and when the field loses focus; clearing it removes the note.
 */
export function AyahNote({ noteKey, href, label }: { noteKey: string; href: string; label: string }) {
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(NOTES_KEY), () => null);
  const stored = parseNotes(raw)[noteKey]?.text ?? "";
  const [draft, setDraft] = useState<string | null>(null); // null: not being edited
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const field = useRef<HTMLTextAreaElement>(null);
  /** What was last saved from the field: left as it is since, it does not go over a note that has come from another device. */
  const sent = useRef<string | null>(null);
  const synced = !!useSyncStatus();

  const save = (text: string) => {
    clearTimeout(timer.current);
    if (text === sent.current) return;
    sent.current = text;
    if (text !== stored) setNote(noteKey, { href, label }, text);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);

  const text = draft ?? stored;
  if (!open && !text) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mx-auto flex items-center gap-1 rounded-full px-3 py-1 text-xs text-muted hover:text-accent"
      >
        <span aria-hidden>✎</span> إضافة ملاحظة
      </button>
    );
  }
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted">ملاحظتي ({synced ? "تُزامَن بين أجهزتك" : "تُحفظ على هذا الجهاز"})</span>
      <textarea
        ref={field}
        value={text}
        rows={Math.min(8, Math.max(2, text.split("\n").length + 1))}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => save(v), 600);
        }}
        onBlur={() => {
          if (draft !== null) save(draft);
          sent.current = null;
          setDraft(null);
          if (!text.trim()) setOpen(false);
        }}
        placeholder="اكتب فائدة أو تدبرًا أو سؤالًا عن هذه الآية…"
        className="w-full resize-y rounded-xl border border-border bg-background px-3 py-2 text-sm leading-7 outline-none focus:border-accent"
      />
    </label>
  );
}
