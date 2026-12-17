import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { QuizSession } from "@/components/learn/quiz-session";
import { loadAttempt } from "@/lib/attempts";
import { getSubject } from "@/lib/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Quiz" };

export default async function QuizPlayPage({ params }: { params: Promise<{ id: string; attemptId: string }> }) {
  const { id, attemptId } = await params;
  const subject = await getSubject(id);
  const supabase = await createSupabaseServerClient();
  const { attempt, questions, answers } = await loadAttempt(supabase, subject.id, attemptId);

  if (attempt.finished_at || questions.length === 0) redirect(`/faecher/${subject.id}/quiz/ergebnis/${attempt.id}`);
  if (attempt.mode === "exam") redirect(`/faecher/${subject.id}/klausur/schreiben/${attempt.id}`);

  return (
    <QuizSession
      subjectId={subject.id}
      attemptId={attempt.id}
      title={`${subject.emoji} ${subject.name}`}
      questions={questions}
      answeredIds={[...answers.keys()]}
      retry={attempt.mode === "retry"}
    />
  );
}
