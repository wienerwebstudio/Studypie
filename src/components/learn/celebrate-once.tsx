"use client";

import { useEffect } from "react";
import { celebrate, type CelebrationKind } from "@/components/celebration";

/** Feiert genau einmal beim Öffnen der Seite (z. B. frische Auswertung) und räumt den URL-Parameter weg. */
export function CelebrateOnce({ kind, param = "neu" }: { kind: CelebrationKind; param?: string }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(param)) return;
    url.searchParams.delete(param);
    window.history.replaceState(null, "", url.pathname + url.search);
    const timer = setTimeout(() => celebrate(kind), 250);
    return () => clearTimeout(timer);
  }, [kind, param]);
  return null;
}
