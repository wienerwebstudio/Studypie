import Link from "next/link";
import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-10">
      {/* dezente Deko */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full bg-pie-rose/60 blur-3xl dark:bg-pie-bordeaux/40" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -right-20 size-80 rounded-full bg-pie-pink/25 blur-3xl dark:bg-pie-red/15" />
      <main className="relative z-10 flex w-full flex-1 flex-col items-center justify-center">{children}</main>
      <footer className="relative z-10 mt-8 text-xs text-muted-foreground">
        <Link href="/datenschutz" className="underline-offset-4 hover:underline">
          Datenschutz
        </Link>
      </footer>
    </div>
  );
}
