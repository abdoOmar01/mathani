import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { CANT_LOAD } from "@/lib/cant-load";

export const CANT_LOAD_MAIN = "rounded-xl border border-accent bg-accent px-4 py-1.5 text-background hover:opacity-90";
export const CANT_LOAD_SIDE = "rounded-xl border border-border px-4 py-1.5 hover:border-accent";

/** What is shown in place of a page that broke (error.tsx) or is not there (not-found.tsx). */
export function CantLoad({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md space-y-3 py-12 text-center">
      <Logo className="mx-auto size-18 text-accent" />
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="leading-8">{children}</div>
      <div className="flex flex-wrap justify-center gap-2 pt-2 text-sm">
        {actions}
        <Link href="/" className={CANT_LOAD_SIDE}>
          {CANT_LOAD.home}
        </Link>
      </div>
    </div>
  );
}
