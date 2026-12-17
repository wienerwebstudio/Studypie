import type { Metadata } from "next";
import { ReviewSession } from "@/components/learn/review-session";
import { getSubject } from "@/lib/data";
import { loadPracticeCards, loadReviewQueue } from "@/lib/review-queue";
import { createSupabaseServerClient, requireProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Karten lernen" };

export default async function SubjectReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ modus?: string }>;
}) {
  const [{ id }, query, { profile }] = await Promise.all([params, searchParams, requireProfile()]);
  const subject = await getSubject(id);
  const supabase = await createSupabaseServerClient();
  const practice = query.modus === "ueben";
  const cards = practice ? await loadPracticeCards(supabase, subject.id) : (await loadReviewQueue(supabase, profile, subject.id)).cards;

  return (
    <ReviewSession
      key={practice ? "ueben" : "lernen"}
      cards={cards}
      subjectId={subject.id}
      title={`${subject.emoji} ${subject.name}`}
      backHref={`/faecher/${subject.id}`}
      practice={practice}
    />
  );
}
