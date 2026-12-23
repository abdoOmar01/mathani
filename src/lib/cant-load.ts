// The words and the look of the pages shown in place of one that cannot be loaded. /unavailable.html
// (served by the service worker) and global-error.tsx stand on their own, without the app's styles,
// scripts or fonts, as those may be what could not be loaded; error.tsx and not-found.tsx are inside
// the app's layout (components/CantLoad.tsx).
export const CANT_LOAD = {
  title: "تعذّر فتح هذه الصفحة",
  offline: "لا يوجد اتصال بالإنترنت، وهذه الصفحة غير محفوظة على جهازك.",
  silent: "لم تصل الصفحة من الشبكة، وهي غير محفوظة على جهازك. قد يكون الاتصال ضعيفًا أو منقطعًا.",
  broken: "حدث خطأ أثناء عرض الصفحة، أو لم يصل بعض ملفاتها. تحقّق من الاتصال ثم أعد المحاولة.",
  auto: "ستُفتح تلقائيًا حين يعود الاتصال.",
  download: "لقراءة المصحف كله دون اتصال، نزّله من صفحة «القراءة دون اتصال».",
  retry: "إعادة المحاولة",
  retrying: "جارٍ المحاولة…",
  still: "لم تصل الصفحة بعد.",
  back: "رجوع",
  home: "الرئيسية",
  offlinePage: "القراءة دون اتصال",
};

const DARK = "color-scheme:dark;--bg:#121513;--fg:#e9e6dd;--muted:#9aa097;--border:#2b312d;--accent:#5cc49b;--on:#121513;--gold:#d9b25a";

/** The colours of globals.css, and as much of its look as these pages need. */
export const CANT_LOAD_CSS = `
:root{color-scheme:light;--bg:#fbf8f1;--fg:#1f2421;--muted:#6b6f68;--border:#e6dfcf;--accent:#0f6b4f;--on:#fff;--gold:#a87a1d}
@media (prefers-color-scheme:dark){:root:not([data-theme]){${DARK}}}
:root[data-theme=dark]{${DARK}}
:root[data-theme=sepia]{--bg:#f3ead6;--fg:#3a2f22;--muted:#76674f;--border:#e0d0ae;--accent:#2c6a46;--gold:#9a6c15}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;background:var(--bg);color:var(--fg);
font:1rem/1.9 "Noto Naskh Arabic","Geeza Pro","Segoe UI",Tahoma,sans-serif;text-align:center;
padding:max(1.5rem,env(safe-area-inset-top)) 1.25rem max(1.5rem,env(safe-area-inset-bottom))}
main{width:100%;max-width:26rem}
svg{width:4.5rem;height:4.5rem;color:var(--accent)}
h1{font-size:1.5rem;line-height:1.5;margin:.75rem 0 .25rem}
p{margin:.5rem 0}
.muted{color:var(--muted);font-size:.875rem}
.row{display:flex;flex-wrap:wrap;justify-content:center;gap:.5rem;margin:1.25rem 0 .5rem}
button,a.btn{font:inherit;font-size:.9375rem;padding:.4rem 1.1rem;border-radius:.75rem;border:1px solid var(--border);
background:none;color:inherit;text-decoration:none;cursor:pointer}
button.main{background:var(--accent);border-color:var(--accent);color:var(--on)}
button:disabled{opacity:.6}
a{color:var(--accent)}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
`;

/** The «مثاني» mark (components/Logo.tsx). */
export const CANT_LOAD_MARK =
  '<svg viewBox="-200 -200 400 400" aria-hidden="true"><g fill="none" stroke-width="30" stroke-linejoin="round">' +
  '<rect x="-130" y="-130" width="260" height="260" stroke="currentColor"/>' +
  '<rect x="-130" y="-130" width="260" height="260" transform="rotate(45)" stroke="var(--gold)"/>' +
  '<circle r="46" fill="currentColor"/></g></svg>';
