// Plain server-rendered buttons; clicks are handled by <AyahActionsHandler> in the root layout.
/** Server-safe markup for the copy and share buttons of one ayah. */
export function AyahActionButtons({ target, refLabel, href }: { target: string; refLabel: string; href: string }) {
  const cls = "ayah-action rounded-full border border-border px-3 py-1 hover:border-accent hover:text-accent";
  return (
    <>
      <button type="button" data-ayah-action="copy" data-target={target} data-ref={refLabel} data-href={href} className={cls}>
        نسخ
      </button>
      <button type="button" data-ayah-action="share" data-target={target} data-ref={refLabel} data-href={href} className={cls}>
        مشاركة
      </button>
    </>
  );
}
