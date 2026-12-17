import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ExamSession } from "@/components/learn/exam-session";
import { loadAttempt } from "@/lib/attempts";
import { getSubject } from "@/lib/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { GivenAnswer } from "@/lib/types";

export const metadata: Metadata = { title: "Probeklausur" };

export default async function ExamWritePage({ params }: { params: Promise<{ id: string; attemptId: string }> }) {
  const { id, attemptId } = await params;
  const subject = await getSubject(id);
  const supabase = await createSupabaseServerClient();
  const { attempt, questions, answers } = await loadAttempt(supabase, subject.id, attemptId);

  if (attempt.finished_at || questions.length === 0 || attempt.mode !== "exam") {
    redirect(`/faecher/${subject.id}/quiz/ergebnis/${attempt.id}`);
  }

  const initialAnswers: Record<string, GivenAnswer> = {};
  for (const [questionId, answer] of answers) initialAnswers[questionId] = answer.given;

  return (
    <ExamSession
      subjectId={subject.id}
      attemptId={attempt.id}
      title={`${subject.emoji} ${subject.name}`}
      questions={questions}
      startedAt={attempt.started_at}
      timeLimitSeconds={attempt.time_limit_seconds ?? questions.length * 90}
      initialAnswers={initialAnswers}
    />
  );
}
