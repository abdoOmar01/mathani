"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { showToast } from "@/components/AyahActions";
import { useSyncStatus } from "@/components/useSyncStatus";
import { withBase } from "@/lib/base-path";
import { SYNC_OFFERED, writeStatus, type Problem } from "@/lib/sync-status";

const PROBLEMS: Record<Problem, string> = {
  "signed-out": "انتهى الاتصال بحساب Google. اتصل من جديد لتعود المزامنة.",
  newer: "النسخة المتزامنة من إصدار أحدث من التطبيق. أعد تحميل الصفحة لتحديثه.",
  bad: "تعذّرت قراءة النسخة المتزامنة، فلم يُغيَّر فيها شيء.",
  full: "لا تتسع ذاكرة المتصفح للمحفوظات المتزامنة.",
  failed: "لم تنجح المزامنة، وستُعاد المحاولة.",
};
/** How signing in went: api/google.ts comes back with it in the address. */
const CAME_BACK: Record<string, string> = {
  ok: "اتصل هذا الجهاز بحسابك",
  denied: "لم تُعطَ الصلاحية، فلم تبدأ المزامنة",
  failed: "تعذّر الاتصال بحساب Google. حاول مرة أخرى",
};

const btn = "rounded-xl border border-border px-4 py-2 text-sm hover:border-accent disabled:opacity-40";

function Connect({ label }: { label: string }) {
  return (
    <form method="post" action={`${withBase("/api/google/")}?do=start`}>
      <button type="submit" className="rounded-xl bg-accent px-4 py-2 text-sm font-bold text-surface">
        {label}
      </button>
    </form>
  );
}

/** On /bookmarks: keeping what is saved the same on the reader's devices, through their Google Drive. */
export function SyncPanel() {
  const status = useSyncStatus();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const how = /^#sync=(\w+)$/.exec(location.hash)?.[1];
    if (!how || !SYNC_OFFERED) return;
    history.replaceState(history.state, "", location.pathname + location.search);
    if (how === "ok") writeStatus({ at: 0 }); // SyncRunner goes on from here
    if (Object.hasOwn(CAME_BACK, how)) showToast(CAME_BACK[how]);
  }, []);

  if (!SYNC_OFFERED || status === undefined) return null;

  const run = async (what: (m: typeof import("@/lib/sync")) => Promise<unknown>) => {
    setBusy(true);
    try {
      await what(await import("@/lib/sync"));
    } catch {
      showToast("تعذّر ذلك دون اتصال بالشبكة");
    }
    setBusy(false);
  };
  const remove = () =>
    run(async (m) => {
      const done = await m.removeCopy();
      setAsking(false);
      showToast(done ? "حُذفت النسخة، وتوقفت المزامنة" : "تعذّر حذف النسخة. حاول مرة أخرى");
    });

  return (
    <section id="sync" className="scroll-mt-20 space-y-2 text-sm">
      <h2 className="font-bold">المزامنة بين الأجهزة</h2>
      {!status ? (
        <>
          <p className="text-muted">
            صِل حسابك في Google على كل جهاز من أجهزتك، فتبقى الختمة وموضع القراءة والمحفوظات والملاحظات واحدة فيها كلها. تُحفظ في مجلد خاص
            بالتطبيق في Google Drive عندك، ولا يرى التطبيق سواه من ملفاتك. <Link href="/privacy" className="text-accent underline">الخصوصية</Link>
          </p>
          <Connect label="المزامنة بحساب Google" />
        </>
      ) : (
        <>
          <p className="text-muted" role="status" data-sync={status.problem ?? "ok"}>
            {status.problem
              ? PROBLEMS[status.problem]
              : status.at
                ? `آخر مزامنة: ${new Date(status.at).toLocaleString("ar-EG", { weekday: "long", hour: "numeric", minute: "numeric" })}`
                : "تبدأ المزامنة…"}
          </p>
          {status.problem === "signed-out" && <Connect label="اتصل من جديد" />}
          {asking ? (
            <div className="space-y-2 rounded-xl border border-border p-3">
              <p>تُحذف النسخة من Google Drive، وتتوقف المزامنة على أجهزتك كلها. ويبقى على كل جهاز ما فيه.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={remove} disabled={busy} className={btn}>
                  احذف النسخة
                </button>
                <button type="button" onClick={() => setAsking(false)} disabled={busy} className={btn}>
                  إلغاء
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {status.problem !== "signed-out" && (
                <button type="button" onClick={() => run((m) => m.syncNow())} disabled={busy} className={btn}>
                  زامن الآن
                </button>
              )}
              <button type="button" onClick={() => run((m) => m.leave())} disabled={busy} className={btn}>
                أوقفها على هذا الجهاز
              </button>
              {status.problem !== "signed-out" && (
                <button type="button" onClick={() => setAsking(true)} disabled={busy} className={btn}>
                  احذف النسخة من Drive
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
