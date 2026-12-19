import { AyahMenu } from "@/components/AyahMenu";
import { ReaderChrome } from "@/components/ReaderChrome";
import { RiwayaRedirect } from "@/components/RiwayaRedirect";

/**
 * Kept while the reader turns pages, so the bars stay as they were (shown or hidden). With another
 * riwaya chosen in the settings, the page opens in that riwaya's mushaf (RiwayaRedirect).
 */
export default function ReaderLayout({ children }: LayoutProps<"/page">) {
  return (
    <>
      <ReaderChrome />
      <AyahMenu />
      <RiwayaRedirect />
      {children}
    </>
  );
}
