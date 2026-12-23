import type { Metadata } from "next";
import { SavedBackup, SavedList } from "@/components/SavedList";
import { SyncPanel } from "@/components/SyncPanel";

export const metadata: Metadata = { title: "المحفوظات" };

// A static shell: the list itself is read from this device's storage (src/lib/saved.ts).
export default function BookmarksPage() {
  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold mb-1">المحفوظات</h1>
        <p className="text-sm text-muted">المواضع التي حفظتها من المصحف، والآيات التي كتبت عليها ملاحظة.</p>
      </header>
      <SavedList />
      <SyncPanel />
      <SavedBackup />
    </div>
  );
}
