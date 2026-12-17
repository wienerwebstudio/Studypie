"use client";

import { useEffect } from "react";
import { applyTheme } from "@/components/layout/theme";
import type { Theme } from "@/lib/types";

/** Übernimmt die im Profil gespeicherte Einstellung und reagiert auf Systemwechsel. */
export function ThemeSync({ theme }: { theme: Theme }) {
  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [theme]);
  return null;
}
