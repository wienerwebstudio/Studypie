import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { CARD_TYPES, QUESTION_TYPES } from "@/lib/types";

export const SUBJECT_COLORS = [
  "#F472B6",
  "#E11D48",
  "#FB7185",
  "#C026D3",
  "#8B5CF6",
  "#3B82F6",
  "#0EA5E9",
  "#14B8A6",
  "#22C55E",
  "#F59E0B",
  "#F97316",
  "#7F1D3A",
] as const;

export const SUBJECT_EMOJIS = [
  "📚", "🧠", "💗", "🍒", "🥧", "🌸", "🧸", "👶", "🧩", "💬", "🛋️", "🔬",
  "📊", "⚖️", "🧬", "📝", "🎓", "🌱", "🦋", "🕊️", "💡", "🗂️", "❤️‍🩹", "🌙",
] as const;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Bitte höchstens ${max} Zeichen.` })
    .transform((value) => (value.length === 0 ? null : value))
    .nullable()
    .optional();

export const subjectSchema = z.object({
  name: z.string().trim().min(1, { error: "Gib deinem Fach einen Namen." }).max(120, { error: "Bitte höchstens 120 Zeichen." }),
  description: optionalText(2000),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, { error: "Ungültige Farbe." }),
  emoji: z.string().trim().min(1, { error: "Wähle ein Emoji." }).max(16),
  exam_date: z
    .string()
    .trim()
    .transform((value) => (value.length === 0 ? null : value))
    .nullable()
    .optional()
    .refine((value) => value == null || isIsoDate(value), { error: "Bitte ein gültiges Datum wählen." }),
  daily_minutes: z.coerce.number().int().min(5, { error: "Mindestens 5 Minuten." }).max(600, { error: "Höchstens 600 Minuten." }).default(45),
});
export type SubjectInput = z.infer<typeof subjectSchema>;

export const flashcardSchema = z.object({
  card_type: z.enum(CARD_TYPES).default("basic"),
  front: z.string().trim().min(1, { error: "Die Vorderseite darf nicht leer sein." }).max(4000),
  back: z.string().trim().min(1, { error: "Die Rückseite darf nicht leer sein." }).max(6000),
  explanation: optionalText(4000),
  source_page: z.coerce.number().int().min(1).max(100000).nullable().optional(),
  source_label: optionalText(200),
});
export type FlashcardInput = z.infer<typeof flashcardSchema>;

const questionBase = {
  question: z.string().trim().min(1, { error: "Die Frage darf nicht leer sein." }).max(4000),
  explanation: optionalText(4000),
  source_page: z.coerce.number().int().min(1).max(100000).nullable().optional(),
  source_label: optionalText(200),
  difficulty: z.coerce.number().int().min(1).max(3).default(2),
};

export const quizQuestionSchema = z.discriminatedUnion("question_type", [
  z.object({
    question_type: z.literal("multiple_choice"),
    ...questionBase,
    options: z
      .array(z.string().trim().min(1, { error: "Antwortmöglichkeiten dürfen nicht leer sein." }).max(600))
      .min(2, { error: "Mindestens zwei Antwortmöglichkeiten." })
      .max(6, { error: "Höchstens sechs Antwortmöglichkeiten." }),
    correct_index: z.coerce.number().int().min(0),
  }),
  z.object({
    question_type: z.literal("true_false"),
    ...questionBase,
    correct_bool: z.boolean(),
  }),
  z.object({
    question_type: z.literal("cloze"),
    ...questionBase,
    question: questionBase.question.refine((value) => /_{3,}/.test(value), {
      error: "Markiere die Lücke im Text mit ____ (vier Unterstrichen).",
    }),
    correct_text: z.string().trim().min(1, { error: "Gib die richtige Lösung an." }).max(300),
    accepted_answers: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
  }),
]);
export type QuizQuestionInput = z.infer<typeof quizQuestionSchema>;

export function validateQuestionConsistency(input: QuizQuestionInput): string | null {
  if (input.question_type === "multiple_choice" && input.correct_index >= input.options.length) {
    return "Die richtige Antwort muss eine der Antwortmöglichkeiten sein.";
  }
  return null;
}

export const questionTypeSchema = z.enum(QUESTION_TYPES);

/** Zerlegt zod-Fehler in { feld: meldung } für Formulare. */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
