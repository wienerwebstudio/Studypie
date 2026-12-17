import { describe, expect, it } from "vitest";
import { generatedFlashcardSchema, generatedQuestionSchema } from "@/lib/ai/schemas";
import { chunkPages } from "@/lib/extract/chunk";
import { checkAnswer } from "@/lib/quiz";
import { flashcardSchema, quizQuestionSchema, validateQuestionConsistency } from "@/lib/validation";
import { DEMO_CARDS, DEMO_PAGES, DEMO_QUESTIONS, DEMO_SUBJECT, DEMO_SUMMARY, DEMO_MARKER } from "../scripts/seed-data";

describe("Demo-Daten für das Seed-Skript", () => {
  it("das Beispielfach ist gültig und als Demo markiert", () => {
    expect(DEMO_SUBJECT.name).toBe("Entwicklungspsychologie");
    expect(DEMO_SUBJECT.description.startsWith(DEMO_MARKER)).toBe(true);
    expect(DEMO_SUBJECT.color).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it("jede Karte besteht dieselbe Prüfung wie manuell oder per KI angelegte Karten", () => {
    expect(DEMO_CARDS.length).toBeGreaterThanOrEqual(20);
    for (const card of DEMO_CARDS) {
      expect(flashcardSchema.safeParse({ ...card, source_page: card.page }).success, card.front).toBe(true);
      expect(generatedFlashcardSchema.safeParse({ ...card, explanation: card.explanation ?? null, source_page: card.page }).success, card.front).toBe(true);
      expect(card.page).toBeGreaterThanOrEqual(1);
      expect(card.page).toBeLessThanOrEqual(DEMO_PAGES.length);
    }
  });

  it("alle fünf Kartentypen kommen vor", () => {
    expect(new Set(DEMO_CARDS.map((card) => card.card_type))).toEqual(new Set(["term_definition", "theory_author", "comparison", "vignette", "basic"]));
    for (const card of DEMO_CARDS.filter((c) => c.card_type === "vignette")) expect(card.front).toMatch(/Welche[s]? (Konzept|Stufe)/);
  });

  it("jede Quizfrage ist gültig, konsistent und mit ihrer Lösung lösbar", () => {
    expect(DEMO_QUESTIONS.length).toBeGreaterThanOrEqual(12);
    for (const q of DEMO_QUESTIONS) {
      const manual = quizQuestionSchema.safeParse({ ...q, accepted_answers: q.accepted_answers ?? [], source_page: q.page });
      expect(manual.success, q.question).toBe(true);
      if (manual.success) expect(validateQuestionConsistency(manual.data)).toBeNull();
      const generated = generatedQuestionSchema.safeParse({
        question_type: q.question_type,
        question: q.question,
        options: q.options ?? [],
        correct_index: q.correct_index ?? null,
        correct_bool: q.correct_bool ?? null,
        correct_text: q.correct_text ?? null,
        accepted_answers: q.accepted_answers ?? [],
        explanation: q.explanation,
        source_page: q.page,
        difficulty: q.difficulty,
      });
      expect(generated.success, q.question).toBe(true);

      const row = {
        question_type: q.question_type,
        correct_index: q.correct_index ?? null,
        correct_bool: q.correct_bool ?? null,
        correct_text: q.correct_text ?? null,
        accepted_answers: q.accepted_answers ?? [],
      };
      const solution = q.question_type === "multiple_choice" ? q.correct_index! : q.question_type === "true_false" ? q.correct_bool! : q.correct_text!;
      expect(checkAnswer(row, solution), q.question).toBe(true);
    }
  });

  it("alle drei Fragetypen kommen vor, Multiple Choice hat vier eindeutige Antworten", () => {
    expect(new Set(DEMO_QUESTIONS.map((q) => q.question_type))).toEqual(new Set(["multiple_choice", "true_false", "cloze"]));
    for (const q of DEMO_QUESTIONS.filter((item) => item.question_type === "multiple_choice")) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
    }
    // Die richtige Antwort steht nicht immer an derselben Stelle.
    expect(new Set(DEMO_QUESTIONS.filter((q) => q.question_type === "multiple_choice").map((q) => q.correct_index)).size).toBeGreaterThanOrEqual(3);
  });

  it("das Demo-Skript lässt sich in Abschnitte mit Überschrift und Seite zerlegen", () => {
    const chunks = chunkPages(DEMO_PAGES.map((page) => ({ page: page.page, text: page.text })));
    expect(chunks.length).toBeGreaterThanOrEqual(DEMO_PAGES.length);
    expect(chunks[0]!.heading).toBe(DEMO_PAGES[0]!.heading);
    for (const page of DEMO_PAGES) expect(page.text.startsWith(page.heading)).toBe(true);
  });

  it("was Karten und Fragen behaupten, steht auch im Demo-Skript", () => {
    const script = DEMO_PAGES.map((page) => page.text).join("\n");
    for (const term of ["Assimilation", "Akkommodation", "Objektpermanenz", "Zone der nächsten Entwicklung", "Scaffolding", "Bowlby (1969)", "Ainsworth et al., 1978", "Main und Solomon (1986)", "Erikson (1950)", "Gilligan (1982)", "Havighurst (1948)", "Feinfühligkeit"]) {
      expect(script, term).toContain(term);
    }
    expect(DEMO_SUMMARY.content.length).toBeGreaterThan(400);
    expect(DEMO_SUMMARY.key_terms.length).toBeGreaterThanOrEqual(5);
  });
});
