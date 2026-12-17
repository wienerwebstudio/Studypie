/** Quiz-Logik: Antworten prüfen, Fragen auswählen, Auswertung. Reine Funktionen. */
import type { GivenAnswer, QuizQuestion } from "@/lib/types";
import { shuffle } from "@/lib/utils";

/** Vereinheitlicht Freitext-Antworten: Groß/Klein, Umlaute, Satzzeichen, Leerraum, Artikel. */
export function normalizeAnswer(value: string): string {
  return value
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/-/g, " ")
    .replace(/\b(der|die|das|den|dem|des|ein|eine|einen|einem|einer)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min((previous[j] as number) + 1, (current[j - 1] as number) + 1, (previous[j - 1] as number) + cost);
    }
    previous = current;
  }
  return previous[b.length] as number;
}

export type ClozeMatch = "exact" | "typo" | "wrong";

/** Lückentext: exakte Treffer (nach Normalisierung) und kleine Tippfehler zählen als richtig. */
export function matchCloze(given: string, correct: string, accepted: readonly string[] = []): ClozeMatch {
  const answer = normalizeAnswer(given);
  if (!answer) return "wrong";
  const targets = [correct, ...accepted].map(normalizeAnswer).filter(Boolean);
  if (targets.includes(answer)) return "exact";
  for (const target of targets) {
    const tolerance = target.length >= 12 ? 2 : target.length >= 5 ? 1 : 0;
    if (tolerance > 0 && levenshtein(answer, target) <= tolerance) return "typo";
  }
  return "wrong";
}

type Checkable = Pick<QuizQuestion, "question_type" | "correct_index" | "correct_bool" | "correct_text" | "accepted_answers">;

export function checkAnswer(question: Checkable, given: GivenAnswer): boolean {
  if (given === null || given === undefined) return false;
  switch (question.question_type) {
    case "multiple_choice":
      return typeof given === "number" && given === question.correct_index;
    case "true_false":
      return typeof given === "boolean" && given === question.correct_bool;
    case "cloze":
      return typeof given === "string" && matchCloze(given, question.correct_text ?? "", question.accepted_answers ?? []) !== "wrong";
    default:
      return false;
  }
}

export function isValidGiven(question: Pick<QuizQuestion, "question_type" | "options">, given: unknown): given is GivenAnswer {
  if (given === null) return true;
  if (question.question_type === "multiple_choice") {
    return typeof given === "number" && Number.isInteger(given) && given >= 0 && given < question.options.length;
  }
  if (question.question_type === "true_false") return typeof given === "boolean";
  return typeof given === "string" && given.length <= 500;
}

export type PickStrategy = "smart" | "random" | "weak";

type Pickable = Pick<QuizQuestion, "id" | "times_answered" | "times_correct">;

/**
 * Wählt Fragen aus:
 *  - smart:  zuerst noch nie beantwortete, dann die mit der schlechtesten Quote
 *  - weak:   nur schon einmal falsch beantwortete (schlechteste zuerst)
 *  - random: zufällig (Probeklausur)
 */
export function pickQuestions<T extends Pickable>(
  questions: readonly T[],
  count: number,
  strategy: PickStrategy,
  random: () => number = Math.random,
): T[] {
  const limit = Math.max(0, Math.min(count, questions.length));
  const mixed = shuffle(questions, random);
  if (strategy === "random") return mixed.slice(0, limit);
  const ratio = (q: Pickable) => (q.times_answered === 0 ? -1 : q.times_correct / q.times_answered);
  if (strategy === "weak") {
    return mixed
      .filter((q) => q.times_answered > 0 && q.times_correct < q.times_answered)
      .sort((a, b) => ratio(a) - ratio(b))
      .slice(0, limit);
  }
  // Stabile Sortierung nach dem Mischen: gleiche Quoten bleiben zufällig angeordnet.
  const picked = [...mixed].sort((a, b) => ratio(a) - ratio(b)).slice(0, limit);
  return shuffle(picked, random);
}

export function percent(correct: number, total: number): number {
  return total <= 0 ? 0 : Math.round((correct / total) * 100);
}

/** Österreichische Notenskala als grobe Orientierung (kein offizieller Schlüssel). */
export function gradeFor(pct: number): { grade: number; label: string } {
  if (pct >= 90) return { grade: 1, label: "Sehr gut" };
  if (pct >= 80) return { grade: 2, label: "Gut" };
  if (pct >= 65) return { grade: 3, label: "Befriedigend" };
  if (pct >= 50) return { grade: 4, label: "Genügend" };
  return { grade: 5, label: "Nicht genügend" };
}

export function scoreMessage(pct: number): { text: string; mood: "proud" | "happy" | "thinking" } {
  if (pct >= 90) return { text: "Wow – das sitzt richtig gut! 💗", mood: "proud" };
  if (pct >= 75) return { text: "Stark! Nur noch ein paar Kleinigkeiten.", mood: "proud" };
  if (pct >= 50) return { text: "Guter Stand – mit den Fehlern von heute wirst du noch besser.", mood: "happy" };
  return { text: "Das war ein Anfang. Schau dir die Erklärungen an – beim nächsten Mal klappt mehr. Du schaffst das 💗", mood: "thinking" };
}

/** Vorschlag fürs Zeitlimit einer Probeklausur: 90 Sekunden pro Frage, auf 5 Minuten gerundet. */
export function suggestedMinutes(questionCount: number): number {
  return Math.max(5, Math.ceil((questionCount * 1.5) / 5) * 5);
}

export function remainingSeconds(startedAt: string, timeLimitSeconds: number | null, now: Date = new Date()): number | null {
  if (!timeLimitSeconds) return null;
  const elapsed = Math.floor((now.getTime() - new Date(startedAt).getTime()) / 1000);
  return Math.max(0, timeLimitSeconds - elapsed);
}

type Answerable = Pick<QuizQuestion, "question_type" | "options" | "correct_index" | "correct_bool" | "correct_text">;

/** Die richtige Lösung als lesbarer Text. */
export function correctAnswerText(question: Answerable): string {
  if (question.question_type === "multiple_choice") return question.options[question.correct_index ?? 0] ?? "";
  if (question.question_type === "true_false") return question.correct_bool ? "Richtig" : "Falsch";
  return question.correct_text ?? "";
}

/** Die gegebene Antwort als lesbarer Text. */
export function givenAnswerText(question: Pick<QuizQuestion, "question_type" | "options">, given: GivenAnswer): string {
  if (given === null || given === undefined || given === "") return "(keine Antwort)";
  if (question.question_type === "multiple_choice") return typeof given === "number" ? (question.options[given] ?? "(keine Antwort)") : "(keine Antwort)";
  if (question.question_type === "true_false") return given === true ? "Richtig" : given === false ? "Falsch" : "(keine Antwort)";
  return String(given);
}
