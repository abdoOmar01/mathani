import type { Metadata, Viewport } from "next";
import Link from "next/link";
import Form from "next/form";
import { Amiri, Amiri_Quran, Noto_Naskh_Arabic, Scheherazade_New } from "next/font/google";
import localFont from "next/font/local";
import { AyahActionsHandler } from "@/components/AyahActions";
import { AudioPlayer } from "@/components/AudioPlayer";
import { GharibPopup } from "@/components/GharibPopup";
import { Icons } from "@/components/Icons";
import { Logo } from "@/components/Logo";
import { NavDrawer } from "@/components/NavDrawer";
import { SavedMarks } from "@/components/SavedMarks";
import { SelectionBar } from "@/components/SelectionBar";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { SettingsMenu } from "@/components/SettingsMenu";
import { SyncRunner } from "@/components/SyncRunner";
import { installBootScript } from "@/lib/install";
import { fitBootScript } from "@/lib/mushaf-fit";
import { settingsBootScript } from "@/lib/prefs";
import { SITE_URL } from "@/lib/site-url";
import { WaqfDefinitions } from "@/components/WaqfDefinitions";
import { WaqfPopup } from "@/components/WaqfPopup";
import { WaqfTooltip } from "@/components/WaqfTooltip";
import "./globals.css";

// The default Quran font: the King Fahd Complex's font of the Madinah mushaf (KFGQPC HAFS Uthmanic
// Script, version 0.18; the signed file unmodified, as its license requires). Earlier versions draw
// the small low meem of iqlab (U+06ED, شِقَاقٍۭ) as a placeholder circle.
const hafs = localFont({
  src: "../fonts/UthmanicHafs1Ver18.ttf",
  weight: "400",
  variable: "--font-hafs",
  display: "swap",
});

// The King Fahd Complex's fonts of the other riwayat (pipeline/riwayat.ts), unmodified: each draws
// the signs only its riwaya's text uses. Not preloaded: a browser downloads one only when the text
// of its riwaya is shown (html[data-riwaya], .riwaya-text in globals.css). next/font takes only
// literal options, so each is written out.
const qalun = localFont({ src: "../fonts/UthmanicQaloun-v-3.0.ttf", variable: "--font-qalun", weight: "400", display: "swap", preload: false });
const warsh = localFont({ src: "../fonts/UthmanicWarsh-v-3.0.ttf", variable: "--font-warsh", weight: "400", display: "swap", preload: false });
const bazzi = localFont({ src: "../fonts/UthmanicBazzi-v-3.0.ttf", variable: "--font-bazzi", weight: "400", display: "swap", preload: false });
const qunbul = localFont({ src: "../fonts/qumbul.7.ttf", variable: "--font-qunbul", weight: "400", display: "swap", preload: false });
const duri = localFont({ src: "../fonts/UthmanicDouri-V20.ttf", variable: "--font-duri", weight: "400", display: "swap", preload: false });
const susi = localFont({ src: "../fonts/UthmanicSousi-v-3.0.ttf", variable: "--font-susi", weight: "400", display: "swap", preload: false });
const shubah = localFont({ src: "../fonts/UthmanicShubah-v-3.0.ttf", variable: "--font-shubah", weight: "400", display: "swap", preload: false });
const riwayaFonts = [qalun, warsh, bazzi, qunbul, duri, susi, shubah].map((f) => f.variable).join(" ");

// Optional Quran font (reading settings), and the fallback for any mark the default font lacks.
const amiriQuran = Amiri_Quran({
  weight: "400",
  subsets: ["arabic"],
  variable: "--font-amiri-quran",
  preload: false,
});

const naskh = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  variable: "--font-naskh",
});

// Optional Quran font (reading settings): only downloaded when chosen.
const scheherazade = Scheherazade_New({
  weight: "400",
  subsets: ["arabic"],
  variable: "--font-scheherazade",
  preload: false,
});

// Surah names in their decorated banners.
const amiri = Amiri({
  weight: "700",
  subsets: ["arabic"],
  variable: "--font-amiri",
  preload: false,
});

const description = "القرآن الكريم بالرسم العثماني مع التفسير وعلامات الوقف وعلوم القرآن لكل آية";

export const metadata: Metadata = {
  // Absolute URLs for link previews; the image is app/opengraph-image.png.
  metadataBase: new URL(`${SITE_URL}/`),
  title: { default: "مثاني", template: "%s | مثاني" },
  description,
  applicationName: "مثاني",
  openGraph: { type: "website", locale: "ar", siteName: "مثاني", title: "مثاني", description },
  twitter: { card: "summary_large_image" },
  // Opened from the iPhone home screen: full screen, without Safari's bars (as on Android, via the manifest).
  appleWebApp: { capable: true, title: "مثاني", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  // Use the whole screen, notch areas included: pages keep clear of them with env(safe-area-inset-*).
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf8f1" },
    { media: "(prefers-color-scheme: dark)", color: "#121513" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the boot script sets data-theme / --quran-scale before React loads.
    <html
      lang="ar"
      dir="rtl"
      className={`${hafs.variable} ${amiriQuran.variable} ${naskh.variable} ${scheherazade.variable} ${amiri.variable} ${riwayaFonts} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: settingsBootScript + ";" + fitBootScript + ";" + installBootScript }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <a href="#content" className="skip-link">
          تخطَّ إلى المحتوى
        </a>
        <header className="site-header border-b border-border bg-surface/80 backdrop-blur sticky top-0 z-30">
          <nav className="mx-auto max-w-4xl flex items-center gap-2 sm:gap-6 px-3 sm:px-4 h-14">
            <NavDrawer />
            <Link href="/" className="flex items-center gap-1.5 font-bold text-base min-[380px]:text-lg text-accent shrink-0">
              <Logo className="size-[1.4em]" />
              مثاني
            </Link>
            <div className="flex min-w-0 gap-3 sm:gap-4 overflow-x-auto whitespace-nowrap text-sm text-muted [scrollbar-width:none]">
              <Link href="/#surahs" className="flex h-14 items-center hover:text-foreground">السور</Link>
              <Link href="/#juz" className="flex h-14 items-center hover:text-foreground">الأجزاء</Link>
              <Link href="/bookmarks" className="flex h-14 items-center hover:text-foreground">المحفوظات</Link>
              <Link href="/khatma" className="flex h-14 items-center hover:text-foreground">الختمة</Link>
              <Link href="/about" className="hidden h-14 items-center hover:text-foreground sm:flex">المصادر</Link>
            </div>
            <div className="ms-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
              <Form action="/search" className="hidden md:block">
                <input
                  type="search"
                  name="q"
                  placeholder="بحث… (٢:٢٥٥)"
                  aria-label="البحث في القرآن"
                  className="w-44 rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-accent"
                />
              </Form>
              <Link
                href="/search"
                aria-label="البحث"
                className="md:hidden size-9 grid place-items-center rounded-lg text-muted hover:text-foreground hover:bg-accent-soft"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" strokeLinecap="round" />
                </svg>
              </Link>
              <SettingsMenu />
            </div>
          </nav>
        </header>
        <main id="content" tabIndex={-1} className="outline-none flex-1 mx-auto w-full max-w-4xl px-3 sm:px-4 py-4 sm:py-6">{children}</main>
        <footer className="border-t border-border text-xs text-muted py-4 px-4 text-center pb-[max(1rem,env(safe-area-inset-bottom))]">
          نص القرآن من{" "}
          <a href="https://tanzil.net" className="underline">مشروع تنزيل</a>
          {" "}· التفاسير من{" "}
          <a href="https://quran.foundation" className="underline">Quran Foundation</a>
          {" "}· <Link href="/about" className="underline">المصادر والتراخيص</Link>
          {" "}· <Link href="/offline" className="underline">القراءة دون اتصال</Link>
          {" "}· <Link href="/privacy" className="underline">الخصوصية</Link>
        </footer>
        <Icons />
        <WaqfDefinitions />
        <WaqfTooltip />
        <WaqfPopup />
        <AyahActionsHandler />
        <AudioPlayer />
        <SavedMarks />
        <SelectionBar />
        <GharibPopup />
        <ServiceWorkerRegister />
        <SyncRunner />
      </body>
    </html>
  );
}
