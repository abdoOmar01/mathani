"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Picker } from "@/components/Picker";
import { Segmented } from "@/components/Segmented";
import { load, peek, type DataMeta } from "@/lib/ayah-data";
import { changeRepeat, getPlayerOptions, playRepeat, preparePlay, sleepAfter, subscribePlayer, type PlayerState } from "@/lib/player";
import { sheetClosed } from "@/lib/popover";
import { SETTINGS_KEY, SPEEDS, parseSettings, readPref, subscribePrefs, writePref } from "@/lib/prefs";
import { arNum, rangeLabel } from "@/lib/quran-text";
import type { ReaderPage } from "@/lib/reader-page";
import { ayahCount, recitationFile, recordingFor, type Place, type RecitationTimes, type Repeat, type RepeatCount } from "@/lib/reciters";

const ID = "play-options";

/** The ayahs to open it with (repeatAyahs). */
let asked: { from: Place; to: Place } | null = null;

/** Opens the options to repeat some ayahs, those selected on the page (SelectionBar). */
export function repeatAyahs(from: Place, to: Place) {
  asked = { from, to };
  preparePlay(from.riwaya);
  document.getElementById(ID)?.showPopover();
}

/**
 * Which time it is, for the bar: of the ayah if each is repeated, and of them all. With the ayah being
 * recited (`ayah`, «الآية ٧»), that comes first, its time in brackets: «الآية ٧ (٢/٣) · المرة ١/٥».
 */
export function repeatLabel({ each, rounds }: Repeat, { said, round }: RepeatCount, ayah?: string) {
  const of = (n: number, all: number) => (all === Infinity ? arNum(n) : `${arNum(n)}/${arNum(all)}`);
  const time = each > 1 && of(said, each);
  return [ayah ? `${ayah}${time ? ` (${time})` : ""}` : time && `الآية ${time}`, rounds > 1 && `المرة ${of(round, rounds)}`].filter(Boolean).join(" · ");
}

type Kind = "none" | "ayah" | "page" | "surah" | "range";
const KINDS: [Kind, string][] = [
  ["none", "بلا"],
  ["ayah", "الآية"],
  ["page", "الصفحة"],
  ["surah", "السورة"],
  ["range", "مقطع"],
];

export const CHIPS = "flex flex-wrap gap-1.5";
export const chip = (on: boolean) =>
  `min-h-10 flex-auto rounded-xl border px-3 text-sm ${on ? "border-accent bg-accent-soft font-bold text-accent" : "border-border hover:border-accent"}`;

const EACH = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const ROUNDS = [...EACH, Infinity];

/** A number of times, by − and +. */
function Times({ label, values, value, onChange }: { label: string; values: number[]; value: number; onChange: (n: number) => void }) {
  const at = values.indexOf(value);
  const button = (name: string, sign: string, to: number | undefined) => (
    <button
      type="button"
      className="grid size-10 place-items-center rounded-lg border border-border hover:border-accent disabled:opacity-40"
      onClick={() => onChange(to!)}
      disabled={to === undefined}
      aria-label={`${name}: ${label}`}
    >
      {sign}
    </button>
  );
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span>{label}</span>
      <span className="flex items-center gap-1">
        {button("أقل", "−", values[at - 1])}
        <output className="min-w-16 text-center font-bold">{value === Infinity ? "بلا حد" : value === 1 ? "مرة" : `${arNum(value)} ×`}</output>
        {button("أكثر", "+", values[at + 1])}
      </span>
    </div>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-2">
    <h3 className="text-sm font-bold">{title}</h3>
    {children}
  </section>
);

/** What is in the panel while it is open, starting from what is set. */
function Options({ riwaya, now, page }: { riwaya: string; now: PlayerState | null; page: ReaderPage | null }) {
  const options = useSyncExternalStore(subscribePlayer, getPlayerOptions, getPlayerOptions);
  const settings = parseSettings(useSyncExternalStore(subscribePrefs, () => readPref(SETTINGS_KEY), () => null));
  const { repeat, sleep } = options;
  /** Where the reader is: the ayah being recited, or the page's first. */
  const [here] = useState<Place>(() => {
    const at = asked?.from ?? now?.place ?? page!.first;
    return { ...at, ayah: at.ayah || 1 };
  });
  const [range, setRange] = useState(() => asked ?? (repeat ? { from: repeat.from, to: repeat.to } : { from: here, to: here }));
  const [kind, setKind] = useState<Kind>(asked || repeat ? "range" : "none");
  const [times, setTimes] = useState(() => ({ each: repeat?.each ?? 1, rounds: repeat?.rounds ?? 3 }));
  const [sleepKind, setSleepKind] = useState<string>(sleep === null ? "none" : sleep === "surah" ? "surah" : "timed");

  // How many ayahs the surah has in this riwaya, and its name.
  const file = recitationFile(recordingFor(settings.reciter, riwaya)!.id);
  const [, loaded] = useState(0);
  useEffect(() => {
    asked = null;
    let here = true;
    void Promise.all([load(file), load("/data/meta.json")]).then(() => here && loaded((n) => n + 1));
    return () => {
      here = false;
    };
  }, [file]);
  const all = peek<RecitationTimes>(file);
  const nameOf = (surah: number) => peek<DataMeta>("/data/meta.json")?.surahs[surah - 1]?.name ?? "";

  const { surah } = kind === "range" ? range.from : here;
  const whole = all && { from: { riwaya, surah, ayah: 1 }, to: { riwaya, surah, ayah: ayahCount(all, surah) } };
  const picked = { none: null, ayah: { from: here, to: here }, page: page && { from: page.first, to: page.last }, surah: whole, range }[kind];
  const several = !!picked && (picked.from.surah !== picked.to.surah || picked.from.ayah !== picked.to.ayah);
  const ayahs = Array.from({ length: all ? ayahCount(all, surah) : 0 }, (_, i) => ({ value: String(i + 1), title: `الآية ${arNum(i + 1)}` }));

  const changeTimes = (patch: Partial<typeof times>) => {
    const next = { ...times, ...patch };
    setTimes(next);
    changeRepeat(next); // what is being repeated already
  };
  return (
    <div className="space-y-5 p-4">
      <Part title="تكرار للحفظ">
        <Segmented
          label="تكرار"
          value={kind}
          options={KINDS.filter(([k]) => k !== "page" || page)}
          onChange={(k) => {
            setKind(k);
            if (k === "none") changeRepeat(null);
          }}
          className={CHIPS}
          itemClass={chip}
        />
        {kind === "range" && range.from.surah === range.to.surah && (
          <div className="grid grid-cols-2 gap-2" data-range>
            <Picker
              label="من"
              value={String(range.from.ayah)}
              options={ayahs.map((o) => ({ ...o, title: `من ${o.title}` }))}
              onChange={(v) => setRange(({ from, to }) => ({ from: { ...from, ayah: Number(v) }, to: { ...to, ayah: Math.max(Number(v), to.ayah) } }))}
            />
            <Picker
              label="إلى"
              value={String(range.to.ayah)}
              options={ayahs.map((o) => ({ ...o, title: `إلى ${o.title}` }))}
              onChange={(v) => setRange(({ from, to }) => ({ from: { ...from, ayah: Math.min(Number(v), from.ayah) }, to: { ...to, ayah: Number(v) } }))}
            />
          </div>
        )}
        {picked && (
          <>
            <p className="text-xs text-muted" data-picked>
              {rangeLabel({ surah: nameOf(picked.from.surah), ayah: picked.from.ayah }, { surah: nameOf(picked.to.surah), ayah: picked.to.ayah })}
            </p>
            {several && <Times label="كل آية" values={EACH} value={times.each} onChange={(each) => changeTimes({ each })} />}
            <Times label={several ? "المقطع كله" : "عدد المرات"} values={ROUNDS} value={times.rounds} onChange={(rounds) => changeTimes({ rounds })} />
            <button
              type="button"
              className="min-h-11 w-full rounded-xl bg-accent text-sm font-bold text-surface"
              onClick={() => {
                playRepeat({ ...picked, each: several ? times.each : 1, rounds: times.rounds });
                document.getElementById(ID)?.hidePopover();
              }}
            >
              ابدأ التكرار
            </button>
          </>
        )}
      </Part>
      <Part title="سرعة التلاوة">
        <SpeedChoice />
      </Part>
      {now && (
        <Part title="إيقاف التلاوة تلقائيًا">
          <Segmented
            label="إيقاف التلاوة تلقائيًا"
            value={sleepKind}
            options={[
              ["none", "بلا"],
              // One set earlier: the choice is its time, below.
              ...(sleepKind === "timed" ? [["timed", "مؤقَّت"] as const] : []),
              ["15", `${arNum(15)} دقيقة`],
              ["30", `${arNum(30)} دقيقة`],
              ["60", "ساعة"],
              ["surah", "آخر السورة"],
            ]}
            onChange={(v) => {
              setSleepKind(v);
              sleepAfter(v === "none" ? null : v === "surah" ? v : Number(v));
            }}
            className={CHIPS}
            itemClass={chip}
          />
          {typeof sleep === "number" && (
            <p className="text-xs text-muted" data-sleep>
              تتوقف عند نهاية الآية التي تُتلى الساعة {new Date(sleep).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" })}.
            </p>
          )}
        </Part>
      )}
    </div>
  );
}

/** How fast it is recited: here, and in the reader's settings. */
export function SpeedChoice() {
  const settings = parseSettings(useSyncExternalStore(subscribePrefs, () => readPref(SETTINGS_KEY), () => null));
  return (
    <Segmented
      label="سرعة التلاوة"
      value={String(settings.speed)}
      options={SPEEDS.map((s) => [String(s), <span key={s} dir="ltr">{`${s.toLocaleString("ar-EG")}×`}</span>] as const)}
      onChange={(speed) => writePref(SETTINGS_KEY, JSON.stringify({ ...settings, speed: Number(speed) }))}
      className="flex gap-1 rounded-xl bg-background p-1"
      itemClass={(on) => `min-h-9 flex-1 rounded-lg text-sm ${on ? "bg-surface font-bold shadow" : "text-muted"}`}
    />
  );
}

/**
 * «خيارات التلاوة», by a button on the recitation's bar: ayahs to repeat, to memorize them (the ayah, the
 * page, the surah, or from one ayah to another; each so many times, and all of them), the speed, and when to
 * stop by itself. On a phone it is a sheet over the bar.
 */
export function PlayOptions({ riwaya, now, page }: { riwaya: string; now: PlayerState | null; page: ReaderPage | null }) {
  const options = useSyncExternalStore(subscribePlayer, getPlayerOptions, getPlayerOptions);
  const [open, setOpen] = useState(false);
  const on = !!options.repeat || options.sleep !== null;
  return (
    <>
      <button
        type="button"
        popoverTarget={ID}
        className={`grid size-9 shrink-0 place-items-center rounded-full min-[380px]:size-10 hover:bg-accent-soft ${on ? "bg-accent-soft text-accent" : ""}`}
        aria-label="خيارات التلاوة"
        title="خيارات التلاوة: تكرار وسرعة وإيقاف تلقائي"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4" />
        </svg>
      </button>
      <div
        id={ID}
        popover="auto"
        role="dialog"
        aria-label="خيارات التلاوة"
        className="sheet play-options"
        onBeforeToggle={(e) => {
          if (e.target !== e.currentTarget) return; // a picker's list, in it
          if (e.newState === "closed") sheetClosed(e.currentTarget);
          setOpen(e.newState === "open");
        }}
      >
        {open && <Options riwaya={riwaya} now={now} page={page} />}
      </div>
    </>
  );
}
