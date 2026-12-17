import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { startOfLocalDay } from "@/lib/dates";
import type { Flashcard, Profile } from "@/lib/types";
import { shuffle } from "@/lib/utils";

export interface ReviewQueue {
  cards: Flashcard[];
  dueCount: number;
  newCount: number;
  /** Wie viele neue Karten heute noch eingeführt werden dürfen. */
  newAllowance: number;
}

/** Wie viele neue Karten wurden heute schon zum ersten Mal gelernt? */
export async function newCardsIntroducedToday(supabase: SupabaseClient, timezone: string): Promise<number> {
  const { count } = await supabase
    .from("review_logs")
    .select("id", { count: "exact", head: true })
    .eq("state", 0)
    .gte("reviewed_at", startOfLocalDay(timezone).toISOString());
  return count ?? 0;
}

/**
 * Stellt die Lernsitzung zusammen: fällige Wiederholungen (älteste zuerst) und danach
 * neue Karten bis zum Tagesziel aus den Einstellungen.
 */
export async function loadReviewQueue(
  supabase: SupabaseClient,
  profile: Pick<Profile, "daily_goal_cards" | "timezone">,
  subjectId: string | null,
  reviewLimit = 100,
): Promise<ReviewQueue> {
  const introduced = await newCardsIntroducedToday(supabase, profile.timezone);
  const newAllowance = Math.max(0, profile.daily_goal_cards - introduced);
  const now = new Date().toISOString();

  let dueQuery = supabase
    .from("flashcards")
    .select("*", { count: "exact" })
    .eq("suspended", false)
    .neq("state", 0)
    .lte("due", now)
    .order("due", { ascending: true })
    .limit(reviewLimit);
  let newQuery = supabase
    .from("flashcards")
    .select("*", { count: "exact" })
    .eq("suspended", false)
    .eq("state", 0)
    .order("created_at", { ascending: true })
    .limit(Math.max(1, newAllowance));
  if (subjectId) {
    dueQuery = dueQuery.eq("subject_id", subjectId);
    newQuery = newQuery.eq("subject_id", subjectId);
  }
  const [due, fresh] = await Promise.all([dueQuery, newQuery]);
  const dueCards = (due.data ?? []) as Flashcard[];
  const newCards = newAllowance > 0 ? ((fresh.data ?? []) as Flashcard[]) : [];
  return {
    cards: [...dueCards, ...newCards],
    dueCount: due.count ?? dueCards.length,
    newCount: fresh.count ?? 0,
    newAllowance,
  };
}

/** „Frei üben“: zufällige Karten ohne Einfluss auf den Lernplan. */
export async function loadPracticeCards(supabase: SupabaseClient, subjectId: string | null, count = 20): Promise<Flashcard[]> {
  let query = supabase.from("flashcards").select("*").eq("suspended", false).limit(600);
  if (subjectId) query = query.eq("subject_id", subjectId);
  const { data } = await query;
  return shuffle((data ?? []) as Flashcard[]).slice(0, count);
}
