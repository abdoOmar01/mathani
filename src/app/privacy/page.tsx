import type { Metadata } from "next";
import Link from "next/link";
import { SYNC_OFFERED } from "@/lib/sync-status";

export const metadata: Metadata = { title: "الخصوصية" };

const H2 = "text-lg font-bold mb-1";
const A = "text-accent underline";

export default function PrivacyPage() {
  return (
    <article className="space-y-6 text-sm leading-7">
      <header>
        <h1 className="text-2xl font-bold mb-2">الخصوصية</h1>
        <p className="text-muted">آخر تحديث: ٢٣ ديسمبر ٢٠٢٦</p>
      </header>

      <section>
        <h2 className={H2}>ما تحفظه على جهازك</h2>
        <p>
          لا يطلب «مثاني» حسابًا للقراءة. المحفوظات والملاحظات والختمة والإعدادات وموضع القراءة تُحفظ في متصفحك، ولا تُرسل إلى
          أي جهة{SYNC_OFFERED && " إلا إذا شغّلت المزامنة"}.
        </p>
      </section>

      <section>
        <h2 className={H2}>من يستقبل طلبات متصفحك</h2>
        <p>
          ككل موقع، يصل عنوان جهازك على الشبكة (IP) إلى الخادم الذي يستضيف الموقع. وإذا شغّلت تلاوة وصل كذلك إلى الموقع الذي
          يستضيف ملفها الصوتي.
        </p>
      </section>

      {SYNC_OFFERED && (
        <>
          <section>
            <h2 className={H2}>المزامنة بحساب Google</h2>
            <p>المزامنة اختيارية، ولا تبدأ إلا حين تصل حسابك في Google من صفحة <Link href="/bookmarks" className={A}>المحفوظات</Link>.</p>
            <ul className="list-disc space-y-1 ps-5">
              <li>تُحفظ الختمة وموضع القراءة والمحفوظات والملاحظات في ملف داخل مجلد خاص بالتطبيق في Google Drive عندك.</li>
              <li>الصلاحية الوحيدة المطلوبة هي هذا المجلد (drive.appdata). لا يستطيع التطبيق رؤية بقية ملفاتك، ولا يطلب اسمك ولا بريدك.</li>
              <li>ينتقل الملف بين متصفحك وGoogle مباشرة، ولا يمر بخادم التطبيق، ولا يطّلع عليه صاحب التطبيق.</li>
              <li>الملف غير مشفَّر بمفتاح خاص بك، فتسري عليه سياسة الخصوصية في Google كسائر ما في حسابك.</li>
              <li>يُحفظ إذن الدخول الذي يعطيه Google في ملف تعريف ارتباط (cookie) مشفَّر في متصفحك. يمر بخادم التطبيق لتجديد الاتصال، ولا يُخزَّن فيه.</li>
              <li>لا تُستعمل هذه البيانات في غير المزامنة، ولا تُباع، ولا تُعطى لأحد، ولا تُستعمل في الإعلانات.</li>
            </ul>
          </section>

          <section>
            <h2 className={H2}>إيقاف المزامنة وحذف البيانات</h2>
            <p>
              من صفحة <Link href="/bookmarks/#sync" className={A}>المحفوظات</Link> توقفها على جهازك، أو تحذف النسخة من Google Drive
              وتسحب صلاحية التطبيق. ولك أن تسحبها أيضًا من{" "}
              <a href="https://myaccount.google.com/connections" className={A} rel="noreferrer">إعدادات حسابك في Google</a>.
            </p>
          </section>

          <section lang="en" dir="ltr">
            <p className="text-muted">
              Mathani&apos;s use and transfer of information received from Google APIs adheres to the{" "}
              <a href="https://developers.google.com/terms/api-services-user-data-policy" className={A} rel="noreferrer">
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements.
            </p>
          </section>
        </>
      )}

      <section>
        <h2 className={H2}>للسؤال</h2>
        <p>
          اكتب في{" "}
          <a href="https://github.com/abdoOmar01/mathani/issues" className={A} rel="noreferrer">
            صفحة المشروع على GitHub
          </a>
          . وما تكتبه هناك يراه الجميع.
        </p>
      </section>
    </article>
  );
}
