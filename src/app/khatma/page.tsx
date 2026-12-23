import type { Metadata } from "next";
import Link from "next/link";
import { KhatmaPage } from "@/components/Khatma";
import { SYNC_OFFERED } from "@/lib/sync-status";

export const metadata: Metadata = { title: "الختمة" };

// A static shell: the khatma itself is read from this device's storage (src/lib/khatma.ts).
export default function Page() {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold mb-1">الختمة</h1>
        <p className="text-sm text-muted">
          وِرد لكل يوم على قدر الأيام التي تختارها. لا تُحسب الصفحات بتقليبها، بل حين تضغط «أتممت ورد اليوم» هنا أو في آخر
          صفحة منه. تُحفظ على هذا الجهاز، وتدخل في النسخة الاحتياطية للمحفوظات
          {SYNC_OFFERED && (
            <>
              ، ولك أن{" "}
              <Link href="/bookmarks/#sync" className="text-accent underline">
                تزامنها بين أجهزتك
              </Link>
            </>
          )}
          .
        </p>
      </header>
      <KhatmaPage />
    </div>
  );
}
