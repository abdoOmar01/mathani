"use client";

import Link from "next/link";
import { useId, useState, useSyncExternalStore } from "react";
import { showToast } from "@/components/AyahActions";
import { CHIPS, chip } from "@/components/PlayOptions";
import { ProgressBar } from "@/components/ProgressBar";
import { Segmented } from "@/components/Segmented";
import { withBase } from "@/lib/base-path";
import { calendarFile, googleCalendarUrl, isTime, reminderOf, timeOf } from "@/lib/calendar";
import {
  DAYS_MAX,
  KHATMA_KEY,
  dayOf,
  daysBetween,
  endOf,
  isFinished,
  newKhatma,
  parseKhatma,
  planOfDays,
  progressOf,
  readTo,
  replan,
  saveKhatma,
  wirdOf,
  type Khatma,
  type Plan,
} from "@/lib/khatma";
import { LAST_READ_KEY, readPref, subscribePrefs, writePref } from "@/lib/prefs";
import { arNum } from "@/lib/quran-text";
import { saveFile } from "@/lib/save-file";

const PAGES = 604;

/** The day, for as long as the page is open: looked at again as the reader comes back to it. */
function subscribeDay(fn: () => void) {
  document.addEventListener("visibilitychange", fn);
  const timer = setInterval(fn, 60_000);
  return () => {
    document.removeEventListener("visibilitychange", fn);
    clearInterval(timer);
  };
}
const useToday = () => useSyncExternalStore(subscribeDay, () => dayOf(new Date()), () => null);
/** The khatma on this device; undefined until it is known (the page as it was built). */
const useKhatma = () => {
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(KHATMA_KEY), () => undefined);
  return raw === undefined ? undefined : parseKhatma(raw);
};

/** A number of things, as Arabic counts them: «صفحة»، «صفحتان»، «٣ صفحات»، «١١ صفحة». */
const count = (n: number, one: string, two: string, few: string, many: string) =>
  n === 1 ? one : n === 2 ? two : `${arNum(n)} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`;
const pagesOf = (n: number) => count(n, "صفحة واحدة", "صفحتان", "صفحات", "صفحة");
const daysOf = (n: number) => count(n, "يوم واحد", "يومان", "أيام", "يومًا");
const spanOf = (from: number, to: number) => (from === to ? `الصفحة ${arNum(from)}` : `الصفحات ${arNum(from)}–${arNum(to)}`);
const dateOf = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" });

/** Says that the reader has read up to a page, with a way back. */
function finishWird(k: Khatma, page: number, today: string) {
  const next = readTo(k, page, today);
  const undo = saveKhatma(next);
  showToast(isFinished(next) ? "ختمت القرآن. تقبّل الله منك" : "أتممت ورد اليوم. تقبّل الله منك", { label: "تراجع", run: undo });
}

/** Where to open the wird: at its first page, or the page of it the reader was last at. */
function useWirdHref(from: number, to: number) {
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(LAST_READ_KEY), () => null);
  const last = Number(/"href":"\/(?:page\/|riwaya\/\?r=[a-z]+&p=)(\d+)/.exec(raw ?? "")?.[1]);
  const going = last > from && last <= to;
  return { href: `/page/${going ? last : from}`, label: going ? "أكمل الورد" : "ابدأ الورد" };
}

function Progress({ k }: { k: Khatma }) {
  const part = progressOf(k);
  return (
    <span className="flex items-center gap-3 text-xs text-muted">
      <ProgressBar part={part} label="ما قُرئ من الختمة" className="flex-1" />
      <span className="tabular-nums">{arNum(Math.floor(part * 100))}٪</span>
    </span>
  );
}

const MAIN = "grid min-h-11 place-items-center rounded-xl bg-accent px-5 text-sm font-bold text-surface";
const SIDE = "grid min-h-11 place-items-center rounded-xl border border-border px-4 text-sm hover:border-accent";

/** Today's wird: its pages, and the way to them; or that it has been read, or the whole khatma. */
function Today({ k, today }: { k: Khatma; today: string }) {
  const wird = wirdOf(k, today);
  const from = wird ? Math.max(wird.from, k.read + 1) : PAGES;
  const { href, label } = useWirdHref(from, wird?.to ?? PAGES);
  if (!wird || isFinished(k)) {
    return (
      <p className="font-bold" data-wird="finished">
        أتممت ختمة القرآن. تقبّل الله منك.
      </p>
    );
  }
  if (wird.done) {
    return (
      <p data-wird="done">
        <span className="block font-bold">أتممت ورد اليوم، تقبّل الله منك</span>
        <span className="block text-sm text-muted">بلغت الصفحة {arNum(k.read)}، ووردك التالي غدًا.</span>
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3" data-wird={`${from}-${wird.to}`}>
      <p>
        <span className="block font-bold">{spanOf(from, wird.to)}</span>
        <span className="block text-sm text-muted">{pagesOf(wird.to - from + 1)}</span>
      </p>
      <Link href={href} className={MAIN}>
        {label}
      </Link>
    </div>
  );
}

const CARD = "rounded-2xl border border-border bg-surface px-5 py-4";

/** The khatma on the home page: today's wird, or a way to begin one. */
export function KhatmaCard() {
  const k = useKhatma();
  const today = useToday();
  if (k === undefined || !today) return null;
  if (!k) {
    return (
      <Link href="/khatma" className={`${CARD} flex items-center justify-between gap-3 hover:border-accent`}>
        <span>
          <span className="block font-bold">ختمة القرآن</span>
          <span className="block text-sm text-muted">وِرد يومي يُقسَّم على الأيام التي تختارها</span>
        </span>
        <span aria-hidden className="text-xl text-accent">←</span>
      </Link>
    );
  }
  return (
    <section className={`${CARD} space-y-3`} aria-label="ورد اليوم">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm text-muted">ورد اليوم</h2>
        <Link href="/khatma" className="text-sm text-accent hover:underline">
          الختمة
        </Link>
      </div>
      <Today k={k} today={today} />
      <Progress k={k} />
    </section>
  );
}

/**
 * On the last page of today's wird, in the reader: says it has been read. Pages are never counted by being
 * turned. On phones, in the page view, it is over the page's foot (globals.css).
 */
export function WirdDone({ page }: { page: number }) {
  const k = useKhatma();
  const today = useToday();
  const wird = k && today ? wirdOf(k, today) : null;
  if (!k || !today || !wird || wird.done || page !== wird.to) return null;
  return (
    <div className="wird-done">
      <button type="button" onClick={() => finishWird(k, page, today)}>
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
        {page === PAGES ? "أتممت الختمة" : "أتممت ورد اليوم"}
      </button>
    </div>
  );
}

const DAYS = [7, 10, 15, 30, 60];
const whole = (text: string, max: number) => {
  // Arabic digits too, as an Arabic keyboard types them.
  const n = Number(text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)));
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
};

function NumberField({ label, value, max, onChange }: { label: string; value: string; max: number; onChange: (v: string) => void }) {
  const id = useId();
  const bad = whole(value, max) === null;
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="text-sm">
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={bad}
        className={`w-24 rounded-xl border bg-background px-3 py-2 text-center text-base outline-none focus:border-accent ${bad ? "border-red-500" : "border-border"}`}
      />
    </div>
  );
}

/** How much a day: by days, or by pages; with, for a new khatma, the page it starts at. */
function PlanForm({ k, today, onDone, onCancel }: { k: Khatma | null; today: string; onDone: (k: Khatma) => void; onCancel?: () => void }) {
  const [by, setBy] = useState<"days" | "pages">(k && "pages" in k.plan ? "pages" : "days");
  const [days, setDays] = useState(k && "end" in k.plan ? String(Math.max(1, daysBetween(today, k.plan.end) + 1)) : "30");
  const [pages, setPages] = useState(k && "pages" in k.plan ? String(k.plan.pages) : "10");
  const [start, setStart] = useState("1");

  const n = by === "days" ? whole(days, DAYS_MAX) : whole(pages, PAGES);
  const first = k ? k.start : whole(start, PAGES);
  const plan: Plan | null = n === null ? null : by === "days" ? planOfDays(n, today) : { pages: n };
  const next = plan && first ? (k ? replan(k, plan, today) : newKhatma(first, plan, today)) : null;
  const wird = next && wirdOf(next, today);
  const end = next && endOf(next, today);
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (next) onDone(next);
      }}
    >
      <Segmented
        label="تقسيم الورد"
        value={by}
        options={[
          ["days", "بعدد الأيام"],
          ["pages", "بعدد الصفحات"],
        ]}
        onChange={setBy}
        className="grid grid-cols-2 gap-1 rounded-xl bg-background p-1"
        itemClass={(on) => `min-h-10 rounded-lg text-sm ${on ? "bg-surface font-bold shadow" : "text-muted"}`}
      />
      {by === "days" ? (
        <div className="space-y-3">
          <Segmented
            label="مدة الختمة"
            value={days}
            options={DAYS.map((d) => [String(d), daysOf(d)] as const)}
            onChange={setDays}
            className={CHIPS}
            itemClass={chip}
          />
          <NumberField label="أو عدد آخر من الأيام" value={days} max={DAYS_MAX} onChange={setDays} />
        </div>
      ) : (
        <NumberField label="عدد الصفحات كل يوم" value={pages} max={PAGES} onChange={setPages} />
      )}
      {!k && <NumberField label="البداية من الصفحة" value={start} max={PAGES} onChange={setStart} />}
      <p className="rounded-xl bg-background px-4 py-3 text-sm" role="status" data-preview>
        {wird && end ? (
          <>
            ورد اليوم {pagesOf(wird.to - wird.from + 1)} ({spanOf(wird.from, wird.to)})، وتختم {end === today ? "اليوم" : dateOf(end)}
            {end !== today && ` (${daysOf(daysBetween(today, end) + 1)})`}.
          </>
        ) : (
          `اكتب عددًا صحيحًا${by === "days" ? ` من ١ إلى ${arNum(DAYS_MAX)} يوم` : ""}، وصفحة من ١ إلى ${arNum(PAGES)}.`
        )}
      </p>
      <div className="flex gap-2">
        <button type="submit" disabled={!next} className={`${MAIN} flex-1 disabled:opacity-40`}>
          {k ? "حفظ الخطة" : "ابدأ الختمة"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={SIDE}>
            إلغاء
          </button>
        )}
      </div>
    </form>
  );
}

/** Another page than the wird's end: read more, or less, or marked by mistake. */
function ReachedForm({ k, today }: { k: Khatma; today: string }) {
  const [page, setPage] = useState(String(Math.max(k.read, k.start)));
  const n = whole(page, PAGES);
  const ok = n !== null && n >= k.start;
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) showToast(`بلغت الصفحة ${arNum(n)}`, { label: "تراجع", run: saveKhatma(readTo(k, n, today)) });
      }}
    >
      <NumberField label="آخر صفحة قرأتها" value={page} max={PAGES} onChange={setPage} />
      <button type="submit" disabled={!ok || n === k.read} className={`${SIDE} w-full disabled:opacity-40`}>
        تصحيح الموضع
      </button>
    </form>
  );
}

const REMINDER_KEY = "wird-reminder";

/** A daily reminder in the reader's calendar, to the khatma's last day. The app cannot change it once it is there. */
function ReminderForm({ k, today }: { k: Khatma; today: string }) {
  const id = useId();
  const saved = useSyncExternalStore(subscribePrefs, () => readPref(REMINDER_KEY), () => null);
  const now = useSyncExternalStore(subscribeDay, () => timeOf(new Date()), () => "");
  const time = isTime(saved) ? saved : "06:00";
  const reminder = reminderOf(k, today, now, time);
  const url = `${location.origin}${withBase("/khatma/")}`;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm">
          وقت التذكير كل يوم
        </label>
        <input
          id={id}
          type="time"
          required
          value={time}
          onChange={(e) => isTime(e.target.value) && writePref(REMINDER_KEY, e.target.value)}
          className="rounded-xl border border-border bg-background px-3 py-2 text-center text-base outline-none focus:border-accent"
        />
      </div>
      {reminder ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <a href={googleCalendarUrl(reminder, url)} target="_blank" rel="noreferrer" className={SIDE}>
              تقويم Google
            </a>
            <button type="button" onClick={() => saveFile("wird.ics", "text/calendar", calendarFile(reminder, url, new Date()))} className={SIDE}>
              تقويم Apple أو Outlook
            </button>
          </div>
          <p className="text-sm text-muted">
            تذكير من {reminder.from === today ? "اليوم" : "الغد"} إلى {dateOf(reminder.to)}. إن تغيّر يوم الختم أو أنهيت الختمة فاحذفه من
            تقويمك، وأضفه من جديد إن شئت.
          </p>
        </>
      ) : (
        <p className="text-sm text-muted">لم يبق في مدة الختمة يوم يُذكَّر به.</p>
      )}
    </div>
  );
}

/** /khatma/: begins a khatma, then shows it, puts it right, changes its plan and ends it. */
export function KhatmaPage() {
  const k = useKhatma();
  const today = useToday();
  const [editing, setEditing] = useState(false);
  if (k === undefined || !today) return null;
  const box = `${CARD} space-y-4`;
  if (!k) {
    return (
      <section className={box}>
        <PlanForm k={null} today={today} onDone={saveKhatma} />
      </section>
    );
  }
  const wird = wirdOf(k, today);
  const finished = isFinished(k);
  const late = "end" in k.plan && k.plan.end < today;
  return (
    <div className="space-y-6">
      <section className={box} aria-label="ورد اليوم">
        <h2 className="text-sm text-muted">ورد اليوم</h2>
        <Today k={k} today={today} />
        {wird && !wird.done && (
          <button type="button" onClick={() => finishWird(k, wird.to, today)} className={`${SIDE} w-full`}>
            أتممت ورد اليوم
          </button>
        )}
        <Progress k={k} />
        {!finished && (
          <p className="text-sm text-muted">
            {late
              ? "انقضت المدة التي اخترتها، فورد اليوم كل ما بقي. غيِّر الخطة لتقسيمه على أيام أخرى."
              : `تختم ${dateOf(endOf(k, today))}. وإن فاتك يوم ${"end" in k.plan ? "وُزِّع ورده على الأيام الباقية" : "تأخر الختم يومًا"}.`}
          </p>
        )}
      </section>
      {finished ? (
        <button type="button" onClick={() => saveKhatma(null)} className={`${MAIN} w-full`}>
          ختمة جديدة
        </button>
      ) : (
        <>
          <section className={box}>
            <h2 className="font-bold">الموضع</h2>
            <ReachedForm key={k.read} k={k} today={today} />
          </section>
          <section className={box}>
            <h2 className="font-bold">الخطة</h2>
            {editing ? (
              <PlanForm
                k={k}
                today={today}
                onDone={(next) => {
                  saveKhatma(next);
                  setEditing(false);
                }}
                onCancel={() => setEditing(false)}
              />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setEditing(true)} className={SIDE}>
                  تغيير الخطة
                </button>
                <button type="button" onClick={() => showToast("أُنهيت الختمة", { label: "تراجع", run: saveKhatma(null) })} className={SIDE}>
                  إنهاء الختمة
                </button>
              </div>
            )}
          </section>
          <section className={box}>
            <h2 className="font-bold">تذكير في التقويم</h2>
            <ReminderForm k={k} today={today} />
          </section>
        </>
      )}
    </div>
  );
}
