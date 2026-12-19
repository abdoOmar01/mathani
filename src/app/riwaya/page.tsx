import type { Metadata } from "next";
import { Suspense } from "react";
import { RiwayaReader, RiwayaSkeleton } from "@/components/RiwayaReader";

export const metadata: Metadata = {
  title: "مصاحف الروايات",
  description: "المصحف برواية قالون وورش والبزي وقنبل والدوري والسوسي وشعبة، صفحةً صفحة كما طبعه مجمع الملك فهد",
};

// One static page for every riwaya and page: /riwaya/?r=warsh&p=50. The riwaya and the page are read
// from the URL in the browser and the page loaded from /data/riwaya/ (src/lib/ayah-data.ts), instead
// of 7 × 604 prerendered pages.
export default function RiwayaPage() {
  return (
    <Suspense fallback={<RiwayaSkeleton />}>
      <RiwayaReader />
    </Suspense>
  );
}
