import type { Metadata } from "next";
import { ReviewSession } from "@/components/learn/review-session";
import { getSubjects } from "@/lib/data";
import { loadPracticeCards, loadReviewQueue } from "@/lib/review-queue";
import { createSupabaseServerClient, requireProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Alle fälligen Karten" };

export default async function AllReviewPage({ searchParams }: { searchParams: Promise<{ modus?: string }> }) {
  const [query, { profile }] = await Promise.all([searchParams, requireProfile()]);
  const supabase = await createSupabaseServerClient();
  const practice = query.modus === "ueben";
  const [cards, subjects] = await Promise.all([
    practice ? loadPracticeCards(supabase, null) : loadReviewQueue(supabase, profile, null).then((queue) => queue.cards),
    getSubjects(),
  ]);
  return (
    <ReviewSession
      key={practice ? "ueben" : "lernen"}
      cards={cards}
      subjectId={null}
      title="Alle Fächer"
      backHref="/lernen"
      practice={practice}
      subjectNames={Object.fromEntries(subjects.map((subject) => [subject.id, `${subject.emoji} ${subject.name}`]))}
    />
  );
}
