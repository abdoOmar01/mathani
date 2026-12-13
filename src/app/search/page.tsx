import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchClient } from "@/components/SearchClient";

export const metadata: Metadata = { title: "البحث" };

export default function SearchPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">البحث في القرآن</h1>
      {/* The query lives in the URL, which is only known in the browser. */}
      <Suspense fallback={<div className="h-16 rounded-2xl border border-border bg-surface" />}>
        <SearchClient />
      </Suspense>
    </div>
  );
}
