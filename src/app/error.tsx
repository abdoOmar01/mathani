"use client";

import { useEffect } from "react";
import { CANT_LOAD_MAIN, CANT_LOAD_SIDE, CantLoad } from "@/components/CantLoad";
import { CANT_LOAD } from "@/lib/cant-load";

/**
 * A page that broke as it was shown, most often because one of its scripts could not be loaded. The
 * browser is asked for the whole page again (not `retry`): a script that failed is not asked for twice.
 */
export default function PageError({ error }: { error: unknown }) {
  useEffect(() => {
    console.error(error);
    const again = () => location.reload();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [error]);

  return (
    <CantLoad
      title={CANT_LOAD.title}
      actions={
        <>
          <button type="button" onClick={() => location.reload()} className={CANT_LOAD_MAIN}>
            {CANT_LOAD.retry}
          </button>
          <button type="button" onClick={() => history.back()} className={CANT_LOAD_SIDE}>
            {CANT_LOAD.back}
          </button>
        </>
      }
    >
      <p>{CANT_LOAD.broken}</p>
    </CantLoad>
  );
}
