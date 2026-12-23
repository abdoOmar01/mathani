import type { Metadata } from "next";
import { CantLoad } from "@/components/CantLoad";

export const metadata: Metadata = { title: "الصفحة غير موجودة" };

export default function NotFound() {
  return (
    <CantLoad title="الصفحة غير موجودة">
      <p>لا توجد صفحة بهذا العنوان. لعلّ الرابط قديم أو فيه خطأ.</p>
    </CantLoad>
  );
}
