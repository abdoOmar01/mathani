import type { Metadata } from "next";
import Link from "next/link";
import { getDataMeta, getQiraatReaders, getQiraatStats } from "@/lib/db";
import { arNum, ayahInfoHref } from "@/lib/quran-text";

export const metadata: Metadata = {
  title: "القراءات العشر",
  description: "القراء العشرة ورواتهم من طريقي الشاطبية والدرة، وما يعنيه قسم «القراءات» في صفحة كل آية",
};

/** The names the book gives a group of readers (see NAMES in pipeline/qiraat.ts). */
const GROUPS: [string, string][] = [
  ["الأخوان", "حمزة والكسائي"],
  ["الأصحاب (الثلاثة الأصحاب)", "حمزة والكسائي وخلف العاشر"],
  ["الكوفيون", "عاصم وحمزة والكسائي وخلف العاشر"],
  ["البصريان", "أبو عمرو ويعقوب"],
  ["المدنيان", "نافع وأبو جعفر"],
  ["الحرميان", "نافع وابن كثير"],
  ["البصري", "أبو عمرو"],
  ["الشامي", "ابن عامر"],
  ["المكي", "ابن كثير"],
  ["خلف في اختياره، خلف العاشر", "خلف البزار قارئًا، وهو العاشر"],
  ["خلف عن حمزة", "خلف راويًا عن حمزة"],
];

/** Reference for the qira'at section of the ayah pages: the ten readers, their rawis, the book's terms. */
export default function QiraatPage() {
  const readers = getQiraatReaders();
  const stats = getQiraatStats();
  const { book } = getDataMeta().qiraat;
  const main = readers.filter((r) => r.reader === r.key);

  return (
    <article className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold mb-1">القراءات العشر</h1>
        <p className="text-sm text-muted leading-7">
          في صفحة كل آية قسمٌ يبيّن ما اختلف فيه القراء العشرة من كلماتها، من طريقي الشاطبية (للسبعة) والدرة (للثلاثة
          المتممة للعشرة)، كما في «{book.title}» ل{book.author}. ويعرض المصحف في هذا التطبيق رواية حفص عن عاصم، والقراءات
          كلها متواترة عن النبي صلى الله عليه وسلم.
        </p>
      </header>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">القراء العشرة ورواتهم</h2>
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-sm">
            <thead className="text-muted">
              <tr className="border-b border-border">
                <th className="px-4 py-2 text-start font-normal">القارئ</th>
                <th className="px-4 py-2 text-start font-normal">راوياه</th>
                <th className="px-4 py-2 text-start font-normal">مواضع الفرش</th>
              </tr>
            </thead>
            <tbody>
              {main.map((r) => {
                const rawis = readers.filter((x) => x.reader === r.key && x.key !== r.key);
                const s = stats.get(r.key);
                return (
                  <tr key={r.key} className="border-b border-border last:border-0">
                    <td className="px-4 py-2 font-bold">{r.name}</td>
                    <td className="px-4 py-2">{rawis.map((x) => x.name).join(" و")}</td>
                    <td className="px-4 py-2 text-muted">{s ? arNum(s.farsh) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">
          العدد: مواضع الفرش التي يُذكر فيها القارئ بنفسه أو براويه أو في جماعة، ولا يدخل فيه ما قرأه مع «الباقين».
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">الفرش والأصول</h2>
        <ul className="space-y-2 text-sm leading-7">
          <li className="rounded-xl border border-border bg-surface px-4 py-3">
            <strong>الفرش</strong>: كلمة بعينها قُرئت بأكثر من وجه، كقوله:{" "}
            <Link href={ayahInfoHref(1, 4)} className="text-accent hover:underline">
              «مالك يوم الدين»
            </Link>{" "}
            قرأها عاصم والكسائي ويعقوب وخلف بالألف، والباقون «ملك». وهذه تُعرض أولًا في صفحة الآية، ويميّز كلَّ موضع
            كلماتُه في نص الآية.
          </li>
          <li className="rounded-xl border border-border bg-surface px-4 py-3">
            <strong>الأصول</strong>: قاعدة مطّردة لقارئ تتكرر في كلمات كثيرة، كالمدّ والإمالة والإدغام وتسهيل الهمز ونقله
            وصلة ميم الجمع. وتُطوى في صفحة الآية تحت «الأصول وما يعمّ القراء».
          </li>
          <li className="rounded-xl border border-border bg-surface px-4 py-3">
            <strong>الممال والمدغم</strong>: يذكر الكتاب في آخر كل ربع من الحزب ما فيه من الإمالة والإدغام، فيُعرض ذلك في
            آيات الربع كلها.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">أسماء الجماعات</h2>
        <dl className="grid gap-x-4 gap-y-1 rounded-xl border border-border bg-surface px-4 py-3 text-sm sm:grid-cols-[auto_1fr]">
          {GROUPS.map(([name, who]) => (
            <div key={name} className="contents">
              <dt className="font-bold">{name}</dt>
              <dd className="text-muted">{who}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted">
          و«الدوري» وحده هو راوي أبي عمرو، فإن أُريد راوي الكسائي قيل: «دوري الكسائي» أو «الدوري عن الكسائي». مرّر على
          اسم القارئ في صفحة الآية ليظهر من هو.
        </p>
      </section>

      <p className="text-xs text-muted">
        النص من{" "}
        <a href={book.url} className="underline">
          نسخة المكتبة الشاملة
        </a>
        ، مع تصويبات الشيخ أبي خالد السلمي على الكتاب (موسومة بـ«مُصحَّح»). انظر{" "}
        <Link href="/about" className="underline">
          المصادر والتراخيص
        </Link>
        .
      </p>
    </article>
  );
}
