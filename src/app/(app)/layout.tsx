import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { localDateString } from "@/lib/dates";
import { effectiveStreak, studiedToday } from "@/lib/gamification";
import { requireProfile } from "@/lib/supabase/server";

// Alle App-Seiten sind nutzerspezifisch → niemals statisch vorrendern oder cachen.
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, profile } = await requireProfile();
  const today = localDateString(profile.timezone);
  const fallbackName = user.email?.split("@")[0] ?? "du";

  return (
    <AppShell
      profile={{
        displayName: profile.display_name?.trim() || fallbackName,
        xp: profile.xp,
        streak: effectiveStreak(profile.streak_current, profile.last_study_date, today),
        studiedToday: studiedToday(profile.last_study_date, today),
        theme: profile.theme,
        celebrations: profile.celebrations,
      }}
    >
      {children}
    </AppShell>
  );
}
