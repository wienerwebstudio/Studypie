import type { Metadata } from "next";
import { PieMascot } from "@/components/mascot/pie-mascot";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 py-10 text-center">
      <PieMascot mood="sleeping" size={150} animated />
      <h1 className="mt-3 text-2xl">Du bist gerade offline</h1>
      <p className="mt-2 text-muted-foreground">
        Pie macht ein Nickerchen, bis das Internet wieder da ist. Sobald du verbunden bist, geht es genau dort weiter, wo du
        aufgehört hast. 💗
      </p>
      {/* Bewusst ein echter Seitenaufruf (kein <Link>), damit der Browser das Netz neu probiert. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a
        href="/"
        className="mt-6 inline-flex h-11 items-center justify-center rounded-2xl bg-primary px-6 font-heading font-bold text-primary-foreground shadow-soft"
      >
        Nochmal versuchen
      </a>
    </div>
  );
}
