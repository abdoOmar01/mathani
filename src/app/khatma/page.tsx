import type { Metadata } from "next";
import { KhatmaPage } from "@/components/Khatma";

export const metadata: Metadata = { title: "الختمة" };

// A static shell: the khatma itself is read from this device's storage (src/lib/khatma.ts).
export default function Page() {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold mb-1">الختمة</h1>
        <p className="text-sm text-muted">
          وِرد لكل يوم على قدر الأيام التي تختارها. لا تُحسب الصفحات بتقليبها، بل حين تضغط «أتممت ورد اليوم» هنا أو في آخر
          صفحة منه. تُحفظ على هذا الجهاز وحده، وتدخل في النسخة الاحتياطية للمحفوظات.
        </p>
      </header>
      <KhatmaPage />
    </div>
  );
}
