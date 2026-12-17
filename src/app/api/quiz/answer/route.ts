import { z } from "zod";
import { AppError } from "@/lib/ai/errors";
import { jsonOk, parseBody, uuidSchema, withUser } from "@/lib/api";
import { checkAnswer, isValidGiven, remainingSeconds } from "@/lib/quiz";
import type { QuizAttempt, QuizQuestion } from "@/lib/types";

const bodySchema = z.object({
  attemptId: uuidSchema,
  questionId: uuidSchema,
  given: z.union([z.number(), z.boolean(), z.string().max(500), z.null()]),
});

/** Speichert eine Antwort. Ob sie stimmt, entscheidet der Server. */
export const POST = withUser("write", async ({ supabase, request }) => {
  const body = await parseBody(request, bodySchema);

  const { data: attemptRow } = await supabase.from("quiz_attempts").select("*").eq("id", body.attemptId).maybeSingle();
  if (!attemptRow) throw new AppError("Diesen Durchgang gibt es nicht (mehr).", 404, "not_found");
  const attempt = attemptRow as QuizAttempt;
  if (attempt.finished_at) throw new AppError("Dieser Durchgang ist schon abgeschlossen.", 409, "finished");
  if (!attempt.question_ids.includes(body.questionId)) throw new AppError("Diese Frage gehört nicht zu diesem Durchgang.", 400, "invalid_question");
  // Kleine Kulanz von 15 Sekunden für die letzte Antwort bei Zeitablauf.
  const left = remainingSeconds(attempt.started_at, attempt.time_limit_seconds ? attempt.time_limit_seconds + 15 : null);
  if (left !== null && left <= 0) throw new AppError("Die Zeit ist abgelaufen.", 409, "time_up");

  const { data: questionRow } = await supabase.from("quiz_questions").select("*").eq("id", body.questionId).maybeSingle();
  if (!questionRow) throw new AppError("Diese Frage gibt es nicht (mehr).", 404, "not_found");
  const question = questionRow as QuizQuestion;
  if (!isValidGiven(question, body.given)) throw new AppError("Ungültige Antwort.", 400, "invalid_answer");

  const correct = checkAnswer(question, body.given);
  const { error } = await supabase.from("quiz_answers").upsert(
    {
      attempt_id: attempt.id,
      question_id: question.id,
      given: body.given,
      is_correct: correct,
      answered_at: new Date().toISOString(),
    },
    { onConflict: "attempt_id,question_id" },
  );
  if (error) throw new AppError("Die Antwort konnte nicht gespeichert werden.", 500, "db_error");
  return jsonOk({ correct });
});
