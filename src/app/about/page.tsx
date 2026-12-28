import type { Metadata } from "next";
import { getSources, getWaqfTypes } from "@/lib/db";
import { arNum } from "@/lib/quran-text";

const syncDate = (iso: string) => {
  const d = new Date(iso);
  return `${arNum(d.getUTCFullYear())}/${arNum(d.getUTCMonth() + 1)}/${arNum(d.getUTCDate())}`;
};

export const metadata: Metadata = { title: "المصادر والتراخيص" };

const KIND_LABEL: Record<string, string> = {
  quran_text: "نص القرآن",
  metadata: "بيانات المصحف",
  tafsir: "التفسير",
  layout: "صفحات المصحف وأسطره",
  tajweed: "أحكام التجويد",
  gharib: "غريب القرآن",
  asbab: "أسباب النزول",
  naskh: "الناسخ والمنسوخ",
  qiraat: "القراءات",
  mutashabih: "المتشابه اللفظي",
  waqf: "الوقف والابتداء",
  riwaya: "نص الروايات",
  recitation: "التلاوات",
};

export default function AboutPage() {
  const sources = getSources();
  const waqfTypes = getWaqfTypes();
  return (
    <article className="space-y-8 text-sm leading-7">
      <header>
        <h1 className="text-2xl font-bold mb-2">المصادر والتراخيص</h1>
        <p className="text-muted">
          كل معلومة في هذا التطبيق منسوبة إلى مصدرها. هذه هي المصادر المستخدمة حاليًا.
        </p>
        <p className="text-muted">
          نصوص التفاسير مقدَّمة من{" "}
          <a href="https://quran.foundation" className="underline">
            مؤسسة القرآن (Quran Foundation)
          </a>{" "}
          عبر خدمة المزامنة (Content Sync)، وتُحدَّث كل سبعة أيام على الأكثر.
        </p>
      </header>

      <section>
        <ul className="space-y-3">
          {sources.map((s) => (
            <li key={s.id} className="rounded-xl border border-border bg-surface px-4 py-3">
              <span className="text-xs text-accent">{KIND_LABEL[s.kind] ?? s.kind}</span>
              <h2 className="font-bold">{s.title}</h2>
              {s.author && (
                <p className="text-muted">
                  {s.author}
                  {s.author_death_hijri && ` (ت ${s.author_death_hijri}هـ)`}
                </p>
              )}
              {s.description && <p>{s.description}</p>}
              <p className="text-xs text-muted">
                {s.license}
                {s.synced_at && ` · آخر مزامنة: ${syncDate(s.synced_at)}`}
                {s.url && (
                  <>
                    {" · "}
                    <a href={s.url} className="underline" dir="ltr">
                      {s.url}
                    </a>
                  </>
                )}
              </p>
              {s.notice && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs text-muted">نص الترخيص</summary>
                  <pre dir="ltr" className="mt-2 text-[11px] leading-5 whitespace-pre-wrap text-left text-muted">
                    {s.notice}
                  </pre>
                </details>
              )}
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted mt-3">
          يعرض التطبيق البسملة في أول كل سورة عنوانًا غير مرقّم كما في المصحف المطبوع، دون أي تغيير في نص
          الآيات.
        </p>
        <p className="text-xs text-muted mt-3">
          الخط الافتراضي للمصحف هو خط مصحف المدينة النبوية «KFGQPC Uthmanic Script HAFS» من{" "}
          <a href="https://qurancomplex.gov.sa" className="underline">
            مجمع الملك فهد لطباعة المصحف الشريف
          </a>
          ، كما نشره المجمع دون تعديل. ولأن هذا الخط يرمز علامتين ترميزًا يختلف عن نص تنزيل (رقم الآية
          داخل زخرفتها، والصفر المستدير فوق الألف الزائدة)، تُعرض هاتان العلامتان بالترميز الذي يتوقعه الخط،
          ويبقى النص المنسوخ والمبحوث فيه نص تنزيل كما هو.
        </p>
        <p className="text-xs text-muted mt-3">
          ونصوص الروايات الأخرى (ورش، قالون، الدوري، البزي، السوسي، شعبة) من مصاحف مجمع الملك فهد الرقمية، تُعرض كلٌّ
          منها بخط المجمع لروايتها كما نشره دون تعديل: مصاحف ورش وقالون والدوري للقراءة كاملةً، والبقية في قسم «القراءات»
          لمقارنة ألفاظها. وقد رقّم كلماتها وطابقها بكلمات رواية حفص{" "}
          <a href="https://github.com/quran-ws/quran-text" className="underline">
            مشروع Quran.ws
          </a>{" "}
          (Data from quran-text by Quran.ws, licensed under CC BY 4.0)، ومنه صفحات كل مصحف وأسطرها كما طُبع. ونص رواية
          قنبل وخطها من مصاحف المجمع كذلك، كما نشرهما مستودع{" "}
          <a href="https://github.com/thetruetruth/quran-data-kfgqpc" className="underline">
            quran-data-kfgqpc
          </a>
          ، ورُتّبت كلماته على صفحات مصحف البزي وأسطره لاتفاقهما فيها. وأما الكلمات المميَّزة بأنها تخالف حفصًا فحسابها
          من هذا التطبيق، وهو يتجاوز فروق الرسم بين المصاحف (كترك السكون) ولا يتجاوز فروق القراءة، والتفريق بين الفرش
          والأصول فيها بحسب ما ذكره «البدور الزاهرة» على تلك الكلمات. وبقية الرواة العشرين ليس لرواياتهم نص رقمي، فتُذكر
          قراءاتهم في قسم «القراءات» وحده.
        </p>
        <p className="text-xs text-muted mt-3">
          ومواضع المتشابه اللفظي يستخرجها هذا التطبيق من نص تنزيل نفسه: يقارن كل آيتين تشتركان في ألفاظ، فيعدّهما موضعًا
          متشابهًا إذا اشتركتا في ثلاث كلمات متتالية فأكثر فيها لفظ غير الحروف والأسماء الكثيرة الدوران، أو في جمل متقاربة
          يفصل بينها لفظ أو لفظان، ويُعلّم ما اختلف بينهما (زيادة أو نقص أو إبدال). وما تكرر بلفظه في ثلاثة مواضع فأكثر
          يُجمع عبارةً واحدة. وتوجيه ما اختلف من كتاب الكرماني المذكور أعلاه، وتُربط كل مسألة فيه بآيتها وبالمواضع التي ذكرها.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-bold mb-2">علامات الوقف</h2>
        <ul className="grid sm:grid-cols-2 gap-2">
          {waqfTypes.map((w) => (
            <li key={w.key} className="flex gap-3 items-center rounded-xl border border-border bg-surface px-4 py-2">
              <span className="grid place-items-center min-w-12 h-12 px-2 shrink-0 rounded-xl bg-accent-soft text-accent text-xl font-bold">
                {w.symbol}
              </span>
              <span>
                <strong>{w.name}</strong>
                <span className="block text-muted">{w.rule}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
