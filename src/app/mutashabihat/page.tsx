import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MutashabihBrowser } from "@/components/MutashabihBrowser";
import { getDataMeta, getMutashabihStats } from "@/lib/db";
import { arNum } from "@/lib/quran-text";

export const metadata: Metadata = {
  title: "المتشابه اللفظي",
  description: "الآيات المتشابهة في ألفاظها سورةً سورة، وما اختلف بينها، وتوجيه الكرماني في «البرهان في توجيه متشابه القرآن»",
};

// One static page for every surah: /mutashabihat/?s=2, read in the browser like /ayah/.
export default function MutashabihatPage() {
  const meta = getDataMeta();
  const stats = getMutashabihStats();
  const book = meta.mutashabihBook;

  return (
    <article className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">المتشابه اللفظي</h1>
        <p className="text-sm text-muted leading-7">
          آيات تتشابه ألفاظها فيلتبس على الحافظ بعضها ببعض: يبدأ الآية ويُتمّها بلفظ أختها. المواضع هنا مستخرجة من نص المصحف
          نفسه، كل آيتين اشتركتا في جملة من الألفاظ، وما اختلف بينهما مُعلَّم بلونه: في القرآن {arNum(stats.pairs)} موضعًا
          متشابهًا، اختلف اللفظ في {arNum(stats.differ)} منها، و{arNum(stats.groups)} عبارة تكررت بلفظها في ثلاثة مواضع فأكثر.
          وتحتها توجيه ما اختلف من «
          <Link href="/about" className="underline hover:text-accent">
            {book.title}
          </Link>
          » ل{book.author} ({arNum(stats.notes)} مسألة).
        </p>
        <p className="text-sm text-muted leading-7">
          وتُعلَّم هذه المواضع في المصحف نفسه إذا فعّلت «تمييز المتشابهات» من الإعدادات، فتضغط على الكلمة لترى أخواتها.
        </p>
      </header>
      <Suspense fallback={<p className="text-sm text-muted">جارٍ التحميل…</p>}>
        <MutashabihBrowser />
      </Suspense>
    </article>
  );
}
