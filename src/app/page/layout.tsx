import { AyahMenu } from "@/components/AyahMenu";
import { ReaderChrome } from "@/components/ReaderChrome";

/** Kept while the reader turns pages, so the bars stay as they were (shown or hidden). */
export default function ReaderLayout({ children }: LayoutProps<"/page">) {
  return (
    <>
      <ReaderChrome />
      <AyahMenu />
      {children}
    </>
  );
}
