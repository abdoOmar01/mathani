import type { Metadata } from "next";
import { OfflineDownload } from "@/components/OfflineDownload";

export const metadata: Metadata = { title: "القراءة دون اتصال" };

export default function OfflinePage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold mb-1">القراءة دون اتصال</h1>
        <p className="text-sm text-muted leading-7">
          ما تفتحه من الصفحات يُحفظ تلقائيًا للقراءة دون اتصال. ولقراءة القرآن كله دون اتصال، نزّل المصحف وعلوم الآيات،
          ثم ما تريد من التفاسير. يُحفظ ذلك في هذا المتصفح على هذا الجهاز.
        </p>
      </header>
      <OfflineDownload />
    </div>
  );
}
