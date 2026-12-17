import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { localDateString } from "@/lib/dates";
import { effectiveStreak, levelFromXp } from "@/lib/gamification";
import type { Profile, SessionKind } from "@/lib/types";

export interface ActivityResult {
  xpEarned: number;
  xp: number;
  level: number;
  leveledUp: boolean;
  streak: number;
  /** true, wenn das die erste Lerneinheit des Tages war (Streak wurde verlängert oder gestartet) */
  streakExtended: boolean;
}

/**
 * Verbucht eine Lerneinheit: Sitzung, XP und Streak in einem Schritt (Postgres-Funktion
 * record_study_activity). Die XP werden immer auf dem Server berechnet.
 */
export async function recordActivity(
  supabase: SupabaseClient,
  userId: string,
  activity: {
    kind: SessionKind;
    subjectId: string | null;
    items: number;
    correct: number;
    durationSeconds: number;
    xp: number;
  },
): Promise<ActivityResult> {
  const { data: before } = await supabase.from("profiles").select("xp, timezone, last_study_date, streak_current").eq("id", userId).maybeSingle();
  const previous = before as Pick<Profile, "xp" | "timezone" | "last_study_date" | "streak_current"> | null;
  const today = localDateString(previous?.timezone);
  const xp = Math.max(0, Math.min(2000, Math.round(activity.xp)));

  const { data, error } = await supabase.rpc("record_study_activity", {
    p_kind: activity.kind,
    p_subject_id: activity.subjectId,
    p_items: Math.max(0, Math.round(activity.items)),
    p_correct: Math.max(0, Math.round(activity.correct)),
    p_duration_seconds: Math.max(0, Math.min(6 * 3600, Math.round(activity.durationSeconds))),
    p_xp: xp,
    p_local_date: today,
  });
  if (error) throw new Error(`Aktivität konnte nicht verbucht werden: ${error.message}`);
  const row = (Array.isArray(data) ? data[0] : data) as Profile;
  const oldXp = previous?.xp ?? 0;
  return {
    xpEarned: xp,
    xp: row.xp,
    level: levelFromXp(row.xp),
    leveledUp: levelFromXp(row.xp) > levelFromXp(oldXp),
    streak: effectiveStreak(row.streak_current, row.last_study_date, today),
    streakExtended: previous?.last_study_date !== today,
  };
}
