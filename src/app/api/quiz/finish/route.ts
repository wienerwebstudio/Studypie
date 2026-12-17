import { z } from "zod";
import { recordActivity, type ActivityResult } from "@/lib/activity";
import { AppError } from "@/lib/ai/errors";
import { jsonOk, parseBody, uuidSchema, withUser } from "@/lib/api";
import { XP } from "@/lib/gamification";
import type { QuizAttempt, QuizQuestion } from "@/lib/types";

const bodySchema = z.object({ attemptId: uuidSchema });

/** Schließt einen Quiz-/Klausur-Durchgang ab: Auswertung, Fragenstatistik, XP. Mehrfachaufrufe sind harmlos. */
export const POST = withUser("write", async ({ supabase, user, request }) => {
  const { attemptId } = await parseBody(request, bodySchema);

  const { data: attemptRow } = await supabase.from("quiz_attempts").select("*").eq("id", attemptId).maybeSingle();
  if (!attemptRow) throw new AppError("Diesen Durchgang gibt es nicht (mehr).", 404, "not_found");
  const attempt = attemptRow as QuizAttempt;
  if (attempt.finished_at) {
    return jsonOk({ correct: attempt.correct_count, total: attempt.total_count, alreadyFinished: true, activity: null });
  }

  const { data: answerRows } = await supabase.from("quiz_answers").select("question_id, is_correct").eq("attempt_id", attempt.id);
  const answers = (answerRows ?? []) as Array<{ question_id: string; is_correct: boolean }>;
  const answered = new Map(answers.map((answer) => [answer.question_id, answer.is_correct]));

  // In der Probeklausur zählen unbeantwortete Fragen als falsch; im Quiz zählt nur, was beantwortet wurde.
  if (attempt.mode === "exam") {
    const missing = attempt.question_ids.filter((id) => !answered.has(id));
    if (missing.length > 0) {
      const { data: stillThere } = await supabase.from("quiz_questions").select("id").in("id", missing);
      const rows = ((stillThere ?? []) as Array<{ id: string }>).map((q) => ({
        attempt_id: attempt.id,
        question_id: q.id,
        given: null,
        is_correct: false,
      }));
      if (rows.length > 0) await supabase.from("quiz_answers").upsert(rows, { onConflict: "attempt_id,question_id" });
      for (const row of rows) answered.set(row.question_id, false);
    }
  }

  const total = attempt.mode === "exam" ? attempt.question_ids.length : answered.size;
  const correct = [...answered.values()].filter(Boolean).length;
  const now = new Date();
  const durationSeconds = Math.max(0, Math.round((now.getTime() - new Date(attempt.started_at).getTime()) / 1000));
  const cappedDuration = attempt.time_limit_seconds ? Math.min(durationSeconds, attempt.time_limit_seconds) : durationSeconds;

  const { data: finished } = await supabase
    .from("quiz_attempts")
    .update({ finished_at: now.toISOString(), duration_seconds: cappedDuration, correct_count: correct, total_count: total })
    .eq("id", attempt.id)
    .is("finished_at", null)
    .select("id");
  if (!finished || finished.length === 0) {
    // Ein paralleler Aufruf war schneller – nichts doppelt verbuchen.
    return jsonOk({ correct, total, alreadyFinished: true, activity: null });
  }

  // Fragenstatistik fortschreiben (für „schwache Fragen zuerst“).
  if (answered.size > 0) {
    const { data: questionRows } = await supabase
      .from("quiz_questions")
      .select("id, times_answered, times_correct")
      .in("id", [...answered.keys()]);
    const questions = (questionRows ?? []) as Array<Pick<QuizQuestion, "id" | "times_answered" | "times_correct">>;
    await Promise.all(
      questions.map((question) =>
        supabase
          .from("quiz_questions")
          .update({
            times_answered: question.times_answered + 1,
            times_correct: question.times_correct + (answered.get(question.id) ? 1 : 0),
            last_answered_at: now.toISOString(),
          })
          .eq("id", question.id),
      ),
    );
  }

  let activity: ActivityResult | null = null;
  if (total > 0) {
    const xp = correct * XP.quizCorrect + (total - correct) * XP.quizWrong + (attempt.mode === "exam" ? XP.examFinished : 0);
    activity = await recordActivity(supabase, user.id, {
      kind: attempt.mode === "exam" ? "exam" : "quiz",
      subjectId: attempt.subject_id,
      items: total,
      correct,
      durationSeconds: cappedDuration,
      xp,
    });
  }
  return jsonOk({ correct, total, alreadyFinished: false, activity });
});
