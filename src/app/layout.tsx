import type { Metadata, Viewport } from "next";
import Link from "next/link";
import Form from "next/form";
import { Amiri_Quran, Noto_Naskh_Arabic } from "next/font/google";
import { AyahActionsHandler } from "@/components/AyahActions";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { SettingsMenu } from "@/components/SettingsMenu";
import { settingsBootScript } from "@/lib/prefs";
import { WaqfDefinitions } from "@/components/WaqfDefinitions";
import "./globals.css";

const amiriQuran = Amiri_Quran({
  weight: "400",
  subsets: ["arabic"],
  variable: "--font-amiri-quran",
});

const naskh = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  variable: "--font-naskh",
});

export const metadata: Metadata = {
  title: { default: "علوم القرآن", template: "%s | علوم القرآن" },
  description: "القرآن الكريم بالرسم العثماني مع التفسير وعلامات الوقف وعلوم القرآن لكل آية",
  applicationName: "علوم القرآن",
};

export const viewport: Viewport = {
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
      className={`${amiriQuran.variable} ${naskh.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: settingsBootScript }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <header className="border-b border-border bg-surface/80 backdrop-blur sticky top-0 z-30">
          <nav className="mx-auto max-w-4xl flex items-center gap-4 sm:gap-6 px-4 h-14">
            <Link href="/" className="font-bold text-lg text-accent shrink-0">
              علوم القرآن
            </Link>
            <div className="flex gap-3 sm:gap-4 text-sm text-muted">
              <Link href="/" className="hover:text-foreground">السور</Link>
              <Link href="/page/1" className="hover:text-foreground">المصحف</Link>
              <Link href="/juz/1" className="hover:text-foreground">الأجزاء</Link>
              <Link href="/about" className="hover:text-foreground hidden sm:inline">المصادر</Link>
            </div>
            <div className="ms-auto flex items-center gap-1">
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
        <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-6">{children}</main>
        <footer className="border-t border-border text-xs text-muted py-4 px-4 text-center">
          نص القرآن من{" "}
          <a href="https://tanzil.net" className="underline">مشروع تنزيل</a>
          {" "}· التفاسير من{" "}
          <a href="https://quran.foundation" className="underline">Quran Foundation</a>
          {" "}· <Link href="/about" className="underline">المصادر والتراخيص</Link>
        </footer>
        <WaqfDefinitions />
        <AyahActionsHandler />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
