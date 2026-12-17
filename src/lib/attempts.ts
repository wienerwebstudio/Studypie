import "server-only";
import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { QuizAnswer, QuizAttempt, QuizQuestion } from "@/lib/types";
import { isUuid } from "@/lib/utils";

export interface LoadedAttempt {
  attempt: QuizAttempt;
  /** Fragen in der Reihenfolge des Durchgangs (gelöschte Fragen fehlen). */
  questions: QuizQuestion[];
  answers: Map<string, QuizAnswer>;
}

export async function loadAttempt(supabase: SupabaseClient, subjectId: string, attemptId: string): Promise<LoadedAttempt> {
  if (!isUuid(attemptId)) notFound();
  const { data: attemptRow } = await supabase.from("quiz_attempts").select("*").eq("id", attemptId).eq("subject_id", subjectId).maybeSingle();
  if (!attemptRow) notFound();
  const attempt = attemptRow as QuizAttempt;

  const [questionResult, answerResult] = await Promise.all([
    attempt.question_ids.length > 0
      ? supabase.from("quiz_questions").select("*").in("id", attempt.question_ids)
      : Promise.resolve({ data: [] as QuizQuestion[] }),
    supabase.from("quiz_answers").select("id, attempt_id, question_id, given, is_correct, answered_at").eq("attempt_id", attempt.id),
  ]);
  const byId = new Map(((questionResult.data ?? []) as QuizQuestion[]).map((question) => [question.id, question]));
  const questions = attempt.question_ids.map((id) => byId.get(id)).filter((question): question is QuizQuestion => question !== undefined);
  const answers = new Map(((answerResult.data ?? []) as QuizAnswer[]).map((answer) => [answer.question_id, answer]));
  return { attempt, questions, answers };
}
