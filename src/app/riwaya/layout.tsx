import { AyahMenu } from "@/components/AyahMenu";
import { ReaderChrome } from "@/components/ReaderChrome";

/** The reader's bars and ayah menu, as for Hafs's pages (src/app/page/layout.tsx). */
export default function RiwayaLayout({ children }: LayoutProps<"/riwaya">) {
  return (
    <>
      <ReaderChrome />
      <AyahMenu />
      {children}
    </>
  );
}
