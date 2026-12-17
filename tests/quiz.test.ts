import { describe, expect, it } from "vitest";
import {
  checkAnswer,
  gradeFor,
  isValidGiven,
  levenshtein,
  matchCloze,
  normalizeAnswer,
  percent,
  pickQuestions,
  remainingSeconds,
  scoreMessage,
  suggestedMinutes,
} from "@/lib/quiz";

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe("Antworten normalisieren", () => {
  it("ignoriert Groß/Klein, Umlaut-Schreibweisen, Satzzeichen und Artikel", () => {
    expect(normalizeAnswer("  Die Über-Ich-Instanz! ")).toBe("ueber ich instanz");
    expect(normalizeAnswer("Verdrängung")).toBe(normalizeAnswer("verdraengung"));
    expect(normalizeAnswer("Straße")).toBe("strasse");
    expect(normalizeAnswer("René Spitz")).toBe("rene spitz");
  });

  it("berechnet die Editierdistanz", () => {
    expect(levenshtein("bowlby", "bowlby")).toBe(0);
    expect(levenshtein("bowlby", "bolwby")).toBe(2);
    expect(levenshtein("", "abc")).toBe(3);
    expect(levenshtein("ainsworth", "ainsworht")).toBe(2);
  });
});

describe("Lückentext", () => {
  it("akzeptiert die Lösung und gleichwertige Antworten", () => {
    expect(matchCloze("john bowlby", "John Bowlby")).toBe("exact");
    expect(matchCloze("Bowlby", "John Bowlby", ["Bowlby", "J. Bowlby"])).toBe("exact");
    expect(matchCloze("das Über-Ich", "Über-Ich")).toBe("exact");
  });

  it("toleriert kleine Tippfehler nur bei ausreichend langen Wörtern", () => {
    expect(matchCloze("Ainsworht", "Ainsworth")).toBe("wrong"); // Vertauschung = 2 Änderungen bei 9 Zeichen
    expect(matchCloze("Ainswort", "Ainsworth")).toBe("typo");
    expect(matchCloze("Akkomodation", "Akkommodation")).toBe("typo");
    expect(matchCloze("Es", "Ich")).toBe("wrong");
    expect(matchCloze("Ic", "Ich")).toBe("wrong");
  });

  it("wertet Leeres und klar Falsches als falsch", () => {
    expect(matchCloze("   ", "Bowlby")).toBe("wrong");
    expect(matchCloze("Freud", "Bowlby")).toBe("wrong");
  });
});

describe("checkAnswer", () => {
  const mc = { question_type: "multiple_choice" as const, correct_index: 2, correct_bool: null, correct_text: null, accepted_answers: [] };
  const tf = { question_type: "true_false" as const, correct_index: null, correct_bool: false, correct_text: null, accepted_answers: [] };
  const cloze = { question_type: "cloze" as const, correct_index: null, correct_bool: null, correct_text: "Assimilation", accepted_answers: ["Angleichung"] };

  it("prüft alle drei Fragetypen", () => {
    expect(checkAnswer(mc, 2)).toBe(true);
    expect(checkAnswer(mc, 1)).toBe(false);
    expect(checkAnswer(tf, false)).toBe(true);
    expect(checkAnswer(tf, true)).toBe(false);
    expect(checkAnswer(cloze, "assimilation")).toBe(true);
    expect(checkAnswer(cloze, "Angleichung")).toBe(true);
    expect(checkAnswer(cloze, "Akkommodation")).toBe(false);
  });

  it("wertet fehlende oder typfremde Antworten als falsch", () => {
    expect(checkAnswer(mc, null)).toBe(false);
    expect(checkAnswer(mc, "2")).toBe(false);
    expect(checkAnswer(tf, 0)).toBe(false);
    expect(checkAnswer(cloze, true)).toBe(false);
  });

  it("validiert eingehende Antworten", () => {
    const options = ["a", "b", "c"];
    expect(isValidGiven({ question_type: "multiple_choice", options }, 2)).toBe(true);
    expect(isValidGiven({ question_type: "multiple_choice", options }, 3)).toBe(false);
    expect(isValidGiven({ question_type: "multiple_choice", options }, 1.5)).toBe(false);
    expect(isValidGiven({ question_type: "true_false", options: [] }, "true")).toBe(false);
    expect(isValidGiven({ question_type: "cloze", options: [] }, "x".repeat(501))).toBe(false);
    expect(isValidGiven({ question_type: "cloze", options: [] }, null)).toBe(true);
  });
});

describe("Fragen auswählen", () => {
  const pool = [
    { id: "neu-1", times_answered: 0, times_correct: 0 },
    { id: "neu-2", times_answered: 0, times_correct: 0 },
    { id: "schwach", times_answered: 4, times_correct: 1 },
    { id: "mittel", times_answered: 4, times_correct: 2 },
    { id: "stark", times_answered: 5, times_correct: 5 },
  ];

  it("smart: zuerst Unbeantwortetes, dann die schwächsten", () => {
    const picked = pickQuestions(pool, 3, "smart", seeded(1)).map((q) => q.id).sort();
    expect(picked).toEqual(["neu-1", "neu-2", "schwach"]);
  });

  it("weak: nur Fragen mit Fehlern, schlechteste zuerst", () => {
    expect(pickQuestions(pool, 5, "weak", seeded(2)).map((q) => q.id)).toEqual(["schwach", "mittel"]);
  });

  it("random: zufällig, ohne Dubletten, begrenzt auf den Pool", () => {
    const picked = pickQuestions(pool, 99, "random", seeded(3));
    expect(picked).toHaveLength(5);
    expect(new Set(picked.map((q) => q.id)).size).toBe(5);
    expect(pickQuestions(pool, 2, "random", seeded(3))).toHaveLength(2);
    expect(pickQuestions([], 5, "smart")).toEqual([]);
    expect(pickQuestions(pool, 0, "smart")).toEqual([]);
  });

  it("verändert den Pool nicht", () => {
    const before = JSON.stringify(pool);
    pickQuestions(pool, 3, "smart", seeded(4));
    expect(JSON.stringify(pool)).toBe(before);
  });
});

describe("Auswertung", () => {
  it("rechnet Prozent und Note", () => {
    expect(percent(7, 10)).toBe(70);
    expect(percent(0, 0)).toBe(0);
    expect(gradeFor(95).grade).toBe(1);
    expect(gradeFor(80).grade).toBe(2);
    expect(gradeFor(65).grade).toBe(3);
    expect(gradeFor(50).grade).toBe(4);
    expect(gradeFor(49).grade).toBe(5);
  });

  it("findet freundliche Worte für jedes Ergebnis", () => {
    expect(scoreMessage(100).mood).toBe("proud");
    expect(scoreMessage(60).mood).toBe("happy");
    expect(scoreMessage(20).text).toContain("Du schaffst das");
  });

  it("schlägt ein Zeitlimit vor und zählt die Restzeit herunter", () => {
    expect(suggestedMinutes(20)).toBe(30);
    expect(suggestedMinutes(2)).toBe(5);
    const start = "2026-12-17T10:00:00.000Z";
    expect(remainingSeconds(start, 600, new Date("2026-12-17T10:04:00.000Z"))).toBe(360);
    expect(remainingSeconds(start, 600, new Date("2026-12-17T11:00:00.000Z"))).toBe(0);
    expect(remainingSeconds(start, null)).toBeNull();
  });
});
