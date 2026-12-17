"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { pickQuestions, type PickStrategy } from "@/lib/quiz";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionResult, QuizQuestion } from "@/lib/types";
import { isUuid } from "@/lib/utils";

async function authed() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  await enforceRateLimit(supabase, "write");
  return supabase;
}

const startSchema = z.object({
  mode: z.enum(["quiz", "exam"]),
  count: z.coerce.number().int().min(1).max(100),
  strategy: z.enum(["smart", "weak", "random"]).default("smart"),
  documentId: z
    .string()
    .optional()
    .transform((value) => (value && isUuid(value) ? value : null)),
  minutes: z.coerce.number().int().min(1).max(240).optional(),
});

/** Startet ein Quiz oder eine Probeklausur und leitet zur Spielseite weiter. */
export async function startAttemptAction(subjectId: string, formData: FormData): Promise<ActionResult> {
  if (!isUuid(subjectId)) return { ok: false, error: "Ungültige ID." };
  const parsed = startSchema.safeParse({
    mode: formData.get("mode"),
    count: formData.get("count"),
    strategy: formData.get("strategy") ?? undefined,
    documentId: formData.get("documentId")?.toString() || undefined,
    minutes: formData.get("minutes") || undefined,
  });
  if (!parsed.success) return { ok: false, error: "Bitte prüf deine Auswahl." };
  const options = parsed.data;
  const supabase = await authed();

  let query = supabase.from("quiz_questions").select("id, times_answered, times_correct, document_id").eq("subject_id", subjectId).limit(3000);
  if (options.documentId) query = query.eq("document_id", options.documentId);
  const { data } = await query;
  const pool = (data ?? []) as Array<Pick<QuizQuestion, "id" | "times_answered" | "times_correct">>;
  if (pool.length === 0) return { ok: false, error: "Für diese Auswahl gibt es noch keine Fragen." };

  const strategy: PickStrategy = options.mode === "exam" ? "random" : options.strategy;
  const picked = pickQuestions(pool, options.count, strategy);
  if (picked.length === 0) {
    return { ok: false, error: "Du hast noch keine Frage falsch beantwortet – stark! Wähl „Klug gemischt“, um weiterzuüben." };
  }

  const { data: attempt, error } = await supabase
    .from("quiz_attempts")
    .insert({
      subject_id: subjectId,
      mode: options.mode,
      question_ids: picked.map((question) => question.id),
      time_limit_seconds: options.mode === "exam" ? (options.minutes ?? Math.ceil(picked.length * 1.5)) * 60 : null,
      total_count: picked.length,
    })
    .select("id")
    .single();
  if (error || !attempt) return { ok: false, error: "Der Durchgang konnte nicht gestartet werden." };

  const id = (attempt as { id: string }).id;
  redirect(options.mode === "exam" ? `/faecher/${subjectId}/klausur/schreiben/${id}` : `/faecher/${subjectId}/quiz/spielen/${id}`);
}

/** „Fehler wiederholen“: neuer Durchgang nur mit den falsch beantworteten Fragen. */
export async function startRetryAction(subjectId: string, attemptId: string): Promise<ActionResult> {
  if (!isUuid(subjectId) || !isUuid(attemptId)) return { ok: false, error: "Ungültige ID." };
  const supabase = await authed();
  const { data: wrong } = await supabase.from("quiz_answers").select("question_id").eq("attempt_id", attemptId).eq("is_correct", false);
  const ids = ((wrong ?? []) as Array<{ question_id: string }>).map((row) => row.question_id);
  if (ids.length === 0) return { ok: false, error: "Es gibt keine Fehler zu wiederholen – perfekt! 💗" };

  // Nur Fragen, die es noch gibt und die zu diesem Fach gehören.
  const { data: existing } = await supabase.from("quiz_questions").select("id").in("id", ids).eq("subject_id", subjectId);
  const valid = new Set(((existing ?? []) as Array<{ id: string }>).map((row) => row.id));
  const questionIds = ids.filter((id) => valid.has(id));
  if (questionIds.length === 0) return { ok: false, error: "Diese Fragen gibt es nicht mehr." };

  const { data: attempt, error } = await supabase
    .from("quiz_attempts")
    .insert({ subject_id: subjectId, mode: "retry", question_ids: questionIds, total_count: questionIds.length })
    .select("id")
    .single();
  if (error || !attempt) return { ok: false, error: "Der Durchgang konnte nicht gestartet werden." };
  redirect(`/faecher/${subjectId}/quiz/spielen/${(attempt as { id: string }).id}`);
}
