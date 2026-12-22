"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { chooseReciter } from "@/components/AudioPlayer";
import { holdHafsPage } from "@/components/RiwayaRedirect";
import { arNum } from "@/lib/quran-text";
import {
  QURAN_FONTS,
  RIWAYAT,
  SCALE_MAX,
  SCALE_MIN,
  SETTINGS_KEY,
  applySettings,
  parseSettings,
  readPref,
  subscribePrefs,
  writePref,
  type RiwayaKey,
  type Settings,
  type Theme,
} from "@/lib/prefs";
import { recitersOf, recordingFor, type ReciterId } from "@/lib/reciters";

const THEMES: [Theme, string][] = [
  ["system", "تلقائي"],
  ["light", "فاتح"],
  ["sepia", "ورقي"],
  ["dark", "داكن"],
];

/** A switch (role="switch") for an on/off reader setting. */
function Toggle({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-border px-3 py-2 text-start hover:border-accent"
    >
      <span className="min-w-0">
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-accent" : "bg-border"}`}
      >
        <span
          className={`absolute top-0.5 size-4 rounded-full bg-surface shadow transition-[inset-inline-start] ${on ? "start-[1.1rem]" : "start-0.5"}`}
        />
      </span>
    </button>
  );
}

const noop = () => () => {};

const FONT_VAR: Record<string, string> = {
  hafs: "var(--font-hafs)",
  amiri: "var(--font-amiri-quran)",
  scheherazade: "var(--font-scheherazade)",
  naskh: "var(--font-naskh)",
};

/** Reader settings (Quran font and text size, theme) in a popover in the header. */
export function SettingsMenu() {
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(SETTINGS_KEY), () => null);
  const settings = parseSettings(raw);
  // Screen Wake Lock: not in every browser (older Safari, Firefox before 126).
  const canWake = useSyncExternalStore(noop, () => "wakeLock" in navigator, () => false);

  const update = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    next.scale = Math.round(Math.min(SCALE_MAX, Math.max(SCALE_MIN, next.scale)) * 10) / 10;
    // The page being read stays on screen until the riwaya's own replaces it.
    if (next.riwaya !== settings.riwaya) holdHafsPage();
    applySettings(next);
    writePref(SETTINGS_KEY, JSON.stringify(next));
  };

  const reciters = recitersOf(settings.riwaya);

  const btn = "size-9 grid place-items-center rounded-lg border border-border hover:border-accent disabled:opacity-40";

  return (
    <>
      <button
        popoverTarget="reader-settings"
        aria-label="إعدادات القراءة"
        title="إعدادات القراءة"
        className="size-9 grid place-items-center rounded-lg text-muted hover:text-foreground hover:bg-accent-soft"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M4 7h10M18 7h2M4 17h4M12 17h8" strokeLinecap="round" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="10" cy="17" r="2" />
        </svg>
      </button>
      <div
        id="reader-settings"
        popover="auto"
        className="settings-popover m-0 w-72 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-2xl border border-border bg-surface text-foreground p-4 shadow-xl space-y-4"
      >
        <div>
          <p className="text-sm font-bold mb-2">حجم خط المصحف</p>
          <div className="flex items-center gap-3">
            <button className={btn} onClick={() => update({ scale: settings.scale - 0.1 })} disabled={settings.scale <= SCALE_MIN} aria-label="تصغير الخط">
              −
            </button>
            <span className="flex-1 text-center quran text-2xl leading-normal" style={{ fontSize: `calc(1.5rem * ${settings.scale})` }}>
              بِسْمِ ٱللَّهِ
            </span>
            <button className={btn} onClick={() => update({ scale: settings.scale + 0.1 })} disabled={settings.scale >= SCALE_MAX} aria-label="تكبير الخط">
              +
            </button>
          </div>
          <p className="text-xs text-muted text-center mt-1">{arNum(Math.round(settings.scale * 100))}٪</p>
          <p className="text-xs text-muted text-center mt-1">
            صفحة المصحف تملأ عرض الشاشة في الهاتف، ويتّسع عرضها بهذا الحجم في الشاشات الكبيرة.
          </p>
        </div>
        <div>
          <p className="text-sm font-bold mb-2">خط المصحف</p>
          <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label="خط المصحف">
            {QURAN_FONTS.map((f) => (
              <button
                key={f.id}
                role="radio"
                aria-checked={settings.font === f.id}
                onClick={() => update({ font: f.id })}
                className={`rounded-xl border px-1 pt-1 pb-1.5 ${
                  settings.font === f.id ? "border-accent bg-accent-soft" : "border-border hover:border-accent"
                }`}
              >
                <span className="block text-xl leading-10" style={{ fontFamily: FONT_VAR[f.id] }}>
                  ٱلْحَمْدُ لِلَّهِ
                </span>
                <span className="block text-xs text-muted">{f.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-sm font-bold mb-1">الرواية</p>
          <p className="text-xs text-muted mb-2">تفتح صفحات المصحف في مصحف الرواية، ويظهر نصها في صفحة الآية.</p>
          <select
            value={settings.riwaya}
            onChange={(e) => update({ riwaya: e.target.value as RiwayaKey })}
            aria-label="الرواية"
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
          >
            {RIWAYAT.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
          {settings.riwaya !== "hafs" && (
            <div className="mt-2">
              <Toggle
                label="تمييز الأصول"
                hint="خط منقَّط تحت ما تخالف فيه الرواية حفصًا من الأصول (المد والإمالة والهمز والإدغام…)، مع الفرش"
                on={settings.usul}
                onChange={(usul) => update({ usul })}
              />
            </div>
          )}
        </div>
        <div>
          <p className="text-sm font-bold mb-1">القارئ</p>
          {reciters.length ? (
            <>
              <p className="text-xs text-muted mb-2">تلاوة مرتلة: من أول الصفحة بزر التشغيل أسفلها، أو من أول السورة بزر عنوانها، أو من أي آية بالضغط على رقمها. تحتاج إلى اتصال بالإنترنت.</p>
              <select
                value={recordingFor(settings.reciter, settings.riwaya)!.reciter}
                onChange={(e) => chooseReciter(e.target.value as ReciterId)}
                aria-label="القارئ"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              >
                {reciters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <p className="text-xs text-muted">لا توجد تلاوة بهذه الرواية لأحد من قراء التطبيق. التلاوات المتاحة: حفص وورش وقالون والدوري عن أبي عمرو.</p>
          )}
        </div>
        <div>
          <p className="text-sm font-bold mb-2">المظهر</p>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-background p-1" role="radiogroup" aria-label="المظهر">
            {THEMES.map(([value, label]) => (
              <button
                key={value}
                role="radio"
                aria-checked={settings.theme === value}
                onClick={() => update({ theme: value })}
                className={`rounded-lg py-1.5 text-sm ${settings.theme === value ? "bg-surface shadow font-bold" : "text-muted"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <Toggle
            label="تلوين أحكام التجويد"
            hint={settings.riwaya === "hafs" ? "في نص المصحف، بألوان أحكام صفحة الآية" : "على رواية حفص وحدها: لا تُلوَّن مصاحف الروايات الأخرى"}
            on={settings.tajweed}
            onChange={(tajweed) => update({ tajweed })}
          />
          <Toggle
            label="تمييز الكلمات الغريبة"
            hint="خط تحت الكلمة، واضغط عليها لمعرفة معناها"
            on={settings.gharib}
            onChange={(gharib) => update({ gharib })}
          />
          <Toggle
            label="تمييز المتشابهات"
            hint="خط تحت ما تشترك فيه الآية مع غيرها، واضغط عليه لمعرفة مواضعه وما اختلف"
            on={settings.mutashabih}
            onChange={(mutashabih) => update({ mutashabih })}
          />
          {canWake && (
            <Toggle
              label="إبقاء الشاشة مضاءة"
              hint="أثناء القراءة في المصحف"
              on={settings.awake}
              onChange={(awake) => update({ awake })}
            />
          )}
        </div>
        <Link
          href="/offline"
          onClick={(e) => e.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover()}
          className="block rounded-xl border border-border px-3 py-2 text-sm hover:border-accent">
          القراءة دون اتصال <span className="text-xs text-muted">· تنزيل المصحف والتفاسير</span>
        </Link>
      </div>
    </>
  );
}
