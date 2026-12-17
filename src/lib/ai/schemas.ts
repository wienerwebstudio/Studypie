import { z } from "zod";
import { CARD_TYPES, QUESTION_TYPES } from "@/lib/types";

/**
 * Zwei Ebenen pro Format:
 *  - „wire“: schlichtes Schema für output_config.format (strukturierte Ausgaben kennen
 *    keine Längen-/Wertebereichs-Regeln und brauchen alle Felder als Pflichtfelder)
 *  - „strict“: die eigentliche Prüfung mit zod, inkl. Normalisierung
 */

const page = z
  .number()
  .nullable()
  .transform((value) => (value != null && Number.isInteger(value) && value >= 1 && value <= 100000 ? value : null));

const nullableText = (max: number) =>
  z
    .string()
    .nullable()
    .transform((value) => {
      const text = value?.trim() ?? "";
      return text.length === 0 ? null : text.slice(0, max);
    });

// ───────────────────────── Zusammenfassung ─────────────────────────
export const summaryWireSchema = z.object({
  title: z.string(),
  summary_markdown: z.string(),
  key_terms: z.array(z.object({ term: z.string(), definition: z.string() })),
});

export const summarySchema = z.object({
  title: z.string().trim().min(1, { error: "title darf nicht leer sein" }).max(200),
  summary_markdown: z.string().trim().min(80, { error: "summary_markdown ist zu kurz" }).max(30000),
  key_terms: z
    .array(
      z.object({
        term: z.string().trim().min(1).max(160),
        definition: z.string().trim().min(1).max(1200),
      }),
    )
    .max(40),
});
export type GeneratedSummary = z.infer<typeof summarySchema>;

// ───────────────────────── Karteikarten ─────────────────────────
export const flashcardWireSchema = z.object({
  card_type: z.enum(CARD_TYPES),
  front: z.string(),
  back: z.string(),
  explanation: z.string().nullable(),
  source_page: z.number().nullable(),
});
export const flashcardsWireSchema = z.object({ cards: z.array(flashcardWireSchema) });

export const generatedFlashcardSchema = z.object({
  card_type: z.enum(CARD_TYPES),
  front: z.string().trim().min(3, { error: "front ist zu kurz" }).max(2000),
  back: z.string().trim().min(1, { error: "back darf nicht leer sein" }).max(4000),
  explanation: nullableText(2000),
  source_page: page,
});
export const flashcardsSchema = z.object({
  cards: z.array(generatedFlashcardSchema).min(1, { error: "cards darf nicht leer sein" }).max(60),
});
export type GeneratedFlashcard = z.infer<typeof generatedFlashcardSchema>;

/** Rettet einzelne gültige Karten aus einer sonst fehlerhaften Antwort. */
export function salvageFlashcards(value: unknown): z.infer<typeof flashcardsSchema> | null {
  const list = Array.isArray(value) ? value : (value as { cards?: unknown } | null)?.cards;
  if (!Array.isArray(list)) return null;
  const cards = list
    .map((item) => generatedFlashcardSchema.safeParse(item))
    .filter((result) => result.success)
    .map((result) => result.data as GeneratedFlashcard)
    .slice(0, 60);
  return cards.length > 0 ? { cards } : null;
}

// ───────────────────────── Quizfragen ─────────────────────────
export const quizQuestionWireSchema = z.object({
  question_type: z.enum(QUESTION_TYPES),
  question: z.string(),
  options: z.array(z.string()),
  correct_index: z.number().nullable(),
  correct_bool: z.boolean().nullable(),
  correct_text: z.string().nullable(),
  accepted_answers: z.array(z.string()),
  explanation: z.string(),
  source_page: z.number().nullable(),
  difficulty: z.number(),
});
export const quizWireSchema = z.object({ questions: z.array(quizQuestionWireSchema) });

const difficulty = z.number().transform((value) => Math.min(3, Math.max(1, Math.round(value))));

export const generatedQuestionSchema = quizQuestionWireSchema
  .extend({
    question: z.string().trim().min(5, { error: "question ist zu kurz" }).max(3000),
    options: z.array(z.string().trim().min(1).max(600)).max(6),
    explanation: z.string().trim().min(1, { error: "explanation fehlt" }).max(3000),
    correct_text: nullableText(300),
    accepted_answers: z.array(z.string().trim().min(1).max(300)).max(10),
    source_page: page,
    difficulty,
  })
  .superRefine((q, ctx) => {
    if (q.question_type === "multiple_choice") {
      if (q.options.length < 3) ctx.addIssue({ code: "custom", path: ["options"], message: "Multiple Choice braucht mindestens 3 Antwortmöglichkeiten" });
      if (q.correct_index == null || !Number.isInteger(q.correct_index) || q.correct_index < 0 || q.correct_index >= q.options.length) {
        ctx.addIssue({ code: "custom", path: ["correct_index"], message: "correct_index muss auf eine vorhandene Antwortmöglichkeit zeigen (0-basiert)" });
      }
      if (new Set(q.options.map((o) => o.toLowerCase())).size !== q.options.length) {
        ctx.addIssue({ code: "custom", path: ["options"], message: "Antwortmöglichkeiten dürfen sich nicht wiederholen" });
      }
    }
    if (q.question_type === "true_false" && q.correct_bool == null) {
      ctx.addIssue({ code: "custom", path: ["correct_bool"], message: "Richtig/Falsch-Fragen brauchen correct_bool" });
    }
    if (q.question_type === "cloze") {
      if (!/_{3,}/.test(q.question)) ctx.addIssue({ code: "custom", path: ["question"], message: "Lückentext braucht genau eine Lücke, markiert mit ____" });
      if (!q.correct_text) ctx.addIssue({ code: "custom", path: ["correct_text"], message: "Lückentext braucht correct_text" });
    }
  })
  .transform((q) => ({
    question_type: q.question_type,
    question: q.question_type === "cloze" ? q.question.replace(/_{3,}/g, "____") : q.question,
    options: q.question_type === "multiple_choice" ? q.options : [],
    correct_index: q.question_type === "multiple_choice" ? q.correct_index : null,
    correct_bool: q.question_type === "true_false" ? q.correct_bool : null,
    correct_text: q.question_type === "cloze" ? q.correct_text : null,
    accepted_answers: q.question_type === "cloze" ? q.accepted_answers : [],
    explanation: q.explanation,
    source_page: q.source_page,
    difficulty: q.difficulty,
  }));

export const quizSchema = z.object({
  questions: z.array(generatedQuestionSchema).min(1, { error: "questions darf nicht leer sein" }).max(40),
});
export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;

export function salvageQuestions(value: unknown): z.infer<typeof quizSchema> | null {
  const list = Array.isArray(value) ? value : (value as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(list)) return null;
  const questions = list
    .map((item) => generatedQuestionSchema.safeParse(item))
    .filter((result) => result.success)
    .map((result) => result.data as GeneratedQuestion)
    .slice(0, 40);
  return questions.length > 0 ? { questions } : null;
}

// ───────────────────────── Karteikarten aus dem Chat ─────────────────────────
export const chatCardsWireSchema = z.object({
  cards: z.array(
    z.object({
      card_type: z.enum(CARD_TYPES),
      front: z.string(),
      back: z.string(),
      explanation: z.string().nullable(),
      source: z.number().nullable(),
    }),
  ),
});

export const chatCardSchema = z.object({
  card_type: z.enum(CARD_TYPES),
  front: z.string().trim().min(3, { error: "front ist zu kurz" }).max(2000),
  back: z.string().trim().min(1, { error: "back darf nicht leer sein" }).max(4000),
  explanation: nullableText(2000),
  source: z
    .number()
    .nullable()
    .transform((value) => (value != null && Number.isInteger(value) && value >= 1 ? value : null)),
});
export const chatCardsSchema = z.object({
  cards: z.array(chatCardSchema).min(1, { error: "cards darf nicht leer sein" }).max(20),
});
export type ChatCard = z.infer<typeof chatCardSchema>;

export function salvageChatCards(value: unknown): z.infer<typeof chatCardsSchema> | null {
  const list = Array.isArray(value) ? value : (value as { cards?: unknown } | null)?.cards;
  if (!Array.isArray(list)) return null;
  const cards = list
    .map((item) => chatCardSchema.safeParse(item))
    .filter((result) => result.success)
    .map((result) => result.data as ChatCard)
    .slice(0, 20);
  return cards.length > 0 ? { cards } : null;
}
