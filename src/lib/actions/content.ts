"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionResult, Flashcard, QuizQuestion, Summary } from "@/lib/types";
import { isUuid } from "@/lib/utils";
import { fieldErrorsOf, flashcardSchema, quizQuestionSchema, validateQuestionConsistency } from "@/lib/validation";

async function authed() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  await enforceRateLimit(supabase, "write");
  return supabase;
}

const INVALID_ID: ActionResult<never> = { ok: false, error: "Ungültige ID." };

function refresh(subjectId: string) {
  revalidatePath(`/faecher/${subjectId}`, "layout");
  revalidatePath("/");
}

// ───────────────────────── Karteikarten ─────────────────────────
export async function saveFlashcardAction(
  subjectId: string,
  cardId: string | null,
  input: unknown,
  documentId: string | null = null,
): Promise<ActionResult<Flashcard>> {
  if (!isUuid(subjectId) || (cardId !== null && !isUuid(cardId)) || (documentId !== null && !isUuid(documentId))) return INVALID_ID;
  const parsed = flashcardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Bitte prüf deine Eingaben.", fieldErrors: fieldErrorsOf(parsed.error) };
  const supabase = await authed();
  const values = {
    card_type: parsed.data.card_type,
    front: parsed.data.front,
    back: parsed.data.back,
    explanation: parsed.data.explanation ?? null,
    source_page: parsed.data.source_page ?? null,
    source_label: parsed.data.source_label ?? null,
  };
  const query = cardId
    ? supabase.from("flashcards").update(values).eq("id", cardId).eq("subject_id", subjectId)
    : supabase.from("flashcards").insert({ ...values, subject_id: subjectId, document_id: documentId, origin: "manual" });
  const { data, error } = await query.select("*").maybeSingle();
  if (error || !data) return { ok: false, error: "Die Karte konnte nicht gespeichert werden." };
  refresh(subjectId);
  return { ok: true, data: data as Flashcard, message: cardId ? "Karte gespeichert" : "Karte angelegt 💗" };
}

export async function deleteFlashcardsAction(subjectId: string, cardIds: string[]): Promise<ActionResult<{ deleted: number }>> {
  if (!isUuid(subjectId) || cardIds.length === 0 || cardIds.length > 500 || !cardIds.every(isUuid)) return INVALID_ID;
  const supabase = await authed();
  const { data, error } = await supabase.from("flashcards").delete().in("id", cardIds).eq("subject_id", subjectId).select("id");
  if (error) return { ok: false, error: "Die Karten konnten nicht gelöscht werden." };
  refresh(subjectId);
  const deleted = data?.length ?? 0;
  return { ok: true, data: { deleted }, message: deleted === 1 ? "Karte gelöscht" : `${deleted} Karten gelöscht` };
}

export async function setFlashcardSuspendedAction(subjectId: string, cardId: string, suspended: boolean): Promise<ActionResult> {
  if (!isUuid(subjectId) || !isUuid(cardId)) return INVALID_ID;
  const supabase = await authed();
  const { error } = await supabase.from("flashcards").update({ suspended }).eq("id", cardId).eq("subject_id", subjectId);
  if (error) return { ok: false, error: "Das hat nicht geklappt." };
  refresh(subjectId);
  return { ok: true, data: undefined, message: suspended ? "Karte pausiert" : "Karte wieder aktiv" };
}

// ───────────────────────── Quizfragen ─────────────────────────
export async function saveQuestionAction(
  subjectId: string,
  questionId: string | null,
  input: unknown,
): Promise<ActionResult<QuizQuestion>> {
  if (!isUuid(subjectId) || (questionId !== null && !isUuid(questionId))) return INVALID_ID;
  const parsed = quizQuestionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Bitte prüf deine Eingaben.", fieldErrors: fieldErrorsOf(parsed.error) };
  const inconsistency = validateQuestionConsistency(parsed.data);
  if (inconsistency) return { ok: false, error: inconsistency };
  const q = parsed.data;
  const values = {
    question_type: q.question_type,
    question: q.question,
    options: q.question_type === "multiple_choice" ? q.options : [],
    correct_index: q.question_type === "multiple_choice" ? q.correct_index : null,
    correct_bool: q.question_type === "true_false" ? q.correct_bool : null,
    correct_text: q.question_type === "cloze" ? q.correct_text : null,
    accepted_answers: q.question_type === "cloze" ? q.accepted_answers : [],
    explanation: q.explanation ?? null,
    source_page: q.source_page ?? null,
    source_label: q.source_label ?? null,
    difficulty: q.difficulty,
  };
  const supabase = await authed();
  const query = questionId
    ? supabase.from("quiz_questions").update(values).eq("id", questionId).eq("subject_id", subjectId)
    : supabase.from("quiz_questions").insert({ ...values, subject_id: subjectId, origin: "manual" });
  const { data, error } = await query.select("*").maybeSingle();
  if (error || !data) return { ok: false, error: "Die Frage konnte nicht gespeichert werden." };
  refresh(subjectId);
  return { ok: true, data: data as QuizQuestion, message: questionId ? "Frage gespeichert" : "Frage angelegt 💗" };
}

export async function deleteQuestionsAction(subjectId: string, questionIds: string[]): Promise<ActionResult<{ deleted: number }>> {
  if (!isUuid(subjectId) || questionIds.length === 0 || questionIds.length > 500 || !questionIds.every(isUuid)) return INVALID_ID;
  const supabase = await authed();
  const { data, error } = await supabase.from("quiz_questions").delete().in("id", questionIds).eq("subject_id", subjectId).select("id");
  if (error) return { ok: false, error: "Die Fragen konnten nicht gelöscht werden." };
  refresh(subjectId);
  const deleted = data?.length ?? 0;
  return { ok: true, data: { deleted }, message: deleted === 1 ? "Frage gelöscht" : `${deleted} Fragen gelöscht` };
}

// ───────────────────────── Zusammenfassungen ─────────────────────────
const summaryInput = z.object({
  title: z.string().trim().min(1, { error: "Bitte gib einen Titel ein." }).max(200),
  content: z.string().trim().min(1, { error: "Die Zusammenfassung darf nicht leer sein." }).max(60000),
});

export async function saveSummaryAction(
  subjectId: string,
  documentId: string | null,
  summaryId: string | null,
  input: unknown,
): Promise<ActionResult<Summary>> {
  if (!isUuid(subjectId) || (documentId !== null && !isUuid(documentId)) || (summaryId !== null && !isUuid(summaryId))) return INVALID_ID;
  const parsed = summaryInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Bitte prüf deine Eingaben.", fieldErrors: fieldErrorsOf(parsed.error) };
  const supabase = await authed();
  const query = summaryId
    ? supabase.from("summaries").update(parsed.data).eq("id", summaryId).eq("subject_id", subjectId)
    : supabase.from("summaries").insert({ ...parsed.data, subject_id: subjectId, document_id: documentId, origin: "manual" });
  const { data, error } = await query.select("*").maybeSingle();
  if (error || !data) return { ok: false, error: "Die Zusammenfassung konnte nicht gespeichert werden." };
  refresh(subjectId);
  return { ok: true, data: data as Summary, message: "Zusammenfassung gespeichert" };
}

export async function deleteSummaryAction(subjectId: string, summaryId: string): Promise<ActionResult> {
  if (!isUuid(subjectId) || !isUuid(summaryId)) return INVALID_ID;
  const supabase = await authed();
  const { error } = await supabase.from("summaries").delete().eq("id", summaryId).eq("subject_id", subjectId);
  if (error) return { ok: false, error: "Die Zusammenfassung konnte nicht gelöscht werden." };
  refresh(subjectId);
  return { ok: true, data: undefined, message: "Zusammenfassung gelöscht" };
}
