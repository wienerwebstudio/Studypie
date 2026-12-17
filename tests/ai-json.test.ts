import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { buildParams, textFromContent, toTokenUsage } from "@/lib/ai/client";
import { AiOutputError } from "@/lib/ai/errors";
import { renderChunks } from "@/lib/ai/generate";
import { extractJson, JsonExtractionError } from "@/lib/ai/json";
import { addUsage, EMPTY_USAGE, estimateCostUsd, formatTokens, formatUsd, priceFor, totalTokens } from "@/lib/ai/pricing";
import { flashcardsTask, quizTask } from "@/lib/ai/prompts";
import { flashcardsSchema, generatedQuestionSchema, quizSchema, salvageFlashcards, salvageQuestions, summarySchema } from "@/lib/ai/schemas";
import { describeIssues, generateStructured, retryInstruction, type StructuredAttempt } from "@/lib/ai/structured";

const usage = { inputTokens: 100, outputTokens: 50, cacheCreationTokens: 0, cacheReadTokens: 0 };
const attempt = (text: string, stopReason: string | null = "end_turn"): StructuredAttempt => ({ text, usage, stopReason, model: "claude-sonnet-5-5" });

describe("extractJson", () => {
  it("liest reines JSON", () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
    expect(extractJson("  [1,2,3]\n")).toEqual([1, 2, 3]);
  });

  it("liest JSON aus einem Markdown-Codeblock", () => {
    expect(extractJson('Hier ist das Ergebnis:\n```json\n{"cards":[]}\n```\nViel Erfolg!')).toEqual({ cards: [] });
    expect(extractJson('```\n{"x":"y"}\n```')).toEqual({ x: "y" });
  });

  it("findet das JSON-Objekt zwischen Begleittext", () => {
    expect(extractJson('Gerne! {"title":"Bindung","n":2} Ich hoffe, das hilft.')).toEqual({ title: "Bindung", n: 2 });
  });

  it("lässt sich von Klammern und Anführungszeichen in Strings nicht verwirren", () => {
    const value = extractJson('Antwort: {"front":"Was bedeutet {x} bzw. \\"Es\\"?","back":"}] Freud"} Ende');
    expect(value).toEqual({ front: 'Was bedeutet {x} bzw. "Es"?', back: "}] Freud" });
  });

  it("meldet leere und abgeschnittene Antworten", () => {
    expect(() => extractJson("")).toThrow(JsonExtractionError);
    expect(() => extractJson("Dazu kann ich nichts sagen.")).toThrow(JsonExtractionError);
    expect(() => extractJson('{"cards":[{"front":"Abgeschn')).toThrow(JsonExtractionError);
  });
});

describe("generateStructured – ein Wiederholungsversuch", () => {
  const schema = z.object({ cards: z.array(z.object({ front: z.string().min(1), back: z.string().min(1) })).min(1) });
  const valid = '{"cards":[{"front":"Es","back":"Triebhafte Instanz"}]}';

  it("gibt gültige Antworten ohne zweiten Aufruf zurück", async () => {
    const request = vi.fn().mockResolvedValue(attempt(valid));
    const result = await generateStructured({ schema, request });
    expect(result.attempts).toBe(1);
    expect(result.data.cards).toHaveLength(1);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(null);
    expect(totalTokens(result.usage)).toBe(150);
  });

  it("fragt bei kaputtem JSON genau einmal neu an und reicht den Fehler weiter", async () => {
    const request = vi.fn().mockResolvedValueOnce(attempt("Das ist kein JSON")).mockResolvedValueOnce(attempt(valid));
    const result = await generateStructured({ schema, request });
    expect(result.attempts).toBe(2);
    expect(request).toHaveBeenCalledTimes(2);
    const retry = request.mock.calls[1]![0] as { feedback: string; previous: string };
    expect(retry.feedback).toMatch(/kein gültiges JSON/);
    expect(retry.previous).toBe("Das ist kein JSON");
    // Tokens beider Versuche werden gezählt
    expect(totalTokens(result.usage)).toBe(300);
  });

  it("fragt bei Schema-Verletzungen neu an und nennt die betroffenen Felder", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(attempt('{"cards":[{"front":"","back":"x"}]}'))
      .mockResolvedValueOnce(attempt(valid));
    await generateStructured({ schema, request });
    const retry = request.mock.calls[1]![0] as { feedback: string };
    expect(retry.feedback).toContain("cards.0.front");
  });

  it("behandelt abgeschnittene Antworten (max_tokens) als Fehler", async () => {
    const request = vi.fn().mockResolvedValueOnce(attempt(valid, "max_tokens")).mockResolvedValueOnce(attempt(valid));
    const result = await generateStructured({ schema, request });
    expect(result.attempts).toBe(2);
    expect((request.mock.calls[1]![0] as { feedback: string }).feedback).toMatch(/abgeschnitten/);
  });

  it("gibt nach zwei Fehlversuchen auf – nie ein dritter Aufruf", async () => {
    const request = vi.fn().mockResolvedValue(attempt("nope"));
    await expect(generateStructured({ schema, request })).rejects.toBeInstanceOf(AiOutputError);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("rettet als letzten Ausweg die gültigen Einträge", async () => {
    const half = '{"cards":[{"front":"Über-Ich","back":"Moralische Instanz"},{"front":"","back":""}]}';
    const request = vi.fn().mockResolvedValue(attempt(half));
    const salvage = vi.fn((value: unknown) => {
      const cards = ((value as { cards: Array<{ front: string; back: string }> }).cards ?? []).filter((c) => c.front && c.back);
      return cards.length > 0 ? { cards } : null;
    });
    const result = await generateStructured({ schema, request, salvage });
    expect(result.data.cards).toEqual([{ front: "Über-Ich", back: "Moralische Instanz" }]);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("formuliert Fehlerbeschreibung und Wiederholungsanweisung", () => {
    const parsed = schema.safeParse({ cards: [] });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(describeIssues(parsed.error)).toContain("cards");
    expect(retryInstruction({ feedback: "X fehlt", previous: "{}" })).toContain("X fehlt");
  });
});

describe("Schemas für erzeugtes Lernmaterial", () => {
  it("akzeptiert und normalisiert Karteikarten", () => {
    const parsed = flashcardsSchema.parse({
      cards: [
        { card_type: "term_definition", front: " Übertragung ", back: "Unbewusste Wiederholung früherer Beziehungsmuster.", explanation: "  ", source_page: 12 },
        { card_type: "vignette", front: "Frau M. …  Welches Konzept passt?", back: "Projektion", explanation: "Merke: nach außen verlagert", source_page: 0 },
      ],
    });
    expect(parsed.cards[0]).toMatchObject({ front: "Übertragung", explanation: null, source_page: 12 });
    expect(parsed.cards[1]!.source_page).toBeNull();
  });

  it("lehnt unbekannte Kartentypen und leere Listen ab", () => {
    expect(flashcardsSchema.safeParse({ cards: [] }).success).toBe(false);
    expect(flashcardsSchema.safeParse({ cards: [{ card_type: "quatsch", front: "abc", back: "d", explanation: null, source_page: null }] }).success).toBe(false);
  });

  const base = { options: [], correct_index: null, correct_bool: null, correct_text: null, accepted_answers: [], explanation: "Weil es so im Skript steht.", source_page: 3, difficulty: 2 };

  it("prüft Multiple-Choice-Fragen", () => {
    const ok = generatedQuestionSchema.safeParse({ ...base, question_type: "multiple_choice", question: "Wer begründete die Bindungstheorie?", options: ["Freud", "Bowlby", "Piaget", "Rogers"], correct_index: 1 });
    expect(ok.success).toBe(true);
    const outOfRange = generatedQuestionSchema.safeParse({ ...base, question_type: "multiple_choice", question: "Wer begründete die Bindungstheorie?", options: ["Freud", "Bowlby", "Piaget"], correct_index: 3 });
    expect(outOfRange.success).toBe(false);
    const duplicate = generatedQuestionSchema.safeParse({ ...base, question_type: "multiple_choice", question: "Wer begründete die Bindungstheorie?", options: ["Freud", "freud", "Piaget"], correct_index: 0 });
    expect(duplicate.success).toBe(false);
  });

  it("prüft Richtig/Falsch und Lückentext und räumt unpassende Felder weg", () => {
    const tf = generatedQuestionSchema.parse({ ...base, question_type: "true_false", question: "Piaget beschreibt vier Stadien.", correct_bool: true, options: ["überflüssig"], correct_index: 2 });
    expect(tf).toMatchObject({ correct_bool: true, options: [], correct_index: null });
    expect(generatedQuestionSchema.safeParse({ ...base, question_type: "true_false", question: "Piaget beschreibt vier Stadien." }).success).toBe(false);

    const cloze = generatedQuestionSchema.parse({ ...base, question_type: "cloze", question: "Die Bindungstheorie stammt von ________.", correct_text: " Bowlby ", accepted_answers: ["John Bowlby"], difficulty: 7 });
    expect(cloze).toMatchObject({ question: "Die Bindungstheorie stammt von ____.", correct_text: "Bowlby", difficulty: 3 });
    expect(generatedQuestionSchema.safeParse({ ...base, question_type: "cloze", question: "Ohne Lücke.", correct_text: "x" }).success).toBe(false);
  });

  it("rettet gültige Einträge aus gemischten Antworten", () => {
    const cards = salvageFlashcards({ cards: [{ card_type: "basic", front: "Was ist das Es?", back: "Triebinstanz", explanation: null, source_page: null }, { foo: "bar" }] });
    expect(cards?.cards).toHaveLength(1);
    expect(salvageFlashcards({ cards: [{ nope: true }] })).toBeNull();
    expect(salvageFlashcards("unsinn")).toBeNull();
    const questions = salvageQuestions([{ ...base, question_type: "true_false", question: "Piaget beschreibt vier Stadien.", correct_bool: false }, null]);
    expect(questions?.questions).toHaveLength(1);
    expect(quizSchema.safeParse({ questions: [] }).success).toBe(false);
  });

  it("verlangt eine substanzielle Zusammenfassung", () => {
    expect(summarySchema.safeParse({ title: "T", summary_markdown: "zu kurz", key_terms: [] }).success).toBe(false);
    expect(summarySchema.safeParse({ title: "Bindung", summary_markdown: "## Überblick\n".padEnd(120, "x"), key_terms: [{ term: "Bindung", definition: "Emotionales Band" }] }).success).toBe(true);
  });
});

describe("Prompts", () => {
  it("nennen Anzahl, Typen und vorhandene Einträge", () => {
    const cards = flashcardsTask({ count: 8, types: ["vignette"], avoid: ["Was ist Übertragung?"], partLabel: "S. 1–10" });
    expect(cards).toContain("8 Karteikarten");
    expect(cards).toContain("Fallvignette");
    expect(cards).not.toContain('"comparison"');
    expect(cards).toContain("Was ist Übertragung?");
    expect(cards).toContain("S. 1–10");
    const quiz = quizTask({ count: 5, types: [], avoid: [] });
    expect(quiz).toContain("multiple_choice");
    expect(quiz).toContain("cloze");
    expect(quiz).not.toContain("Dubletten");
  });
});

describe("Claude-Anbindung", () => {
  it("aktiviert das serverseitige Ausweichmodell nur für Sonnet", () => {
    const sonnet = buildParams({ model: "claude-sonnet-5-5", system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 100 });
    expect(sonnet.fallbacks).toBe("default");
    expect(sonnet.betas).toContain("server-side-fallback-2026-07-01");
    const haiku = buildParams({ model: "claude-haiku-5-5", system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 100 });
    expect(haiku.fallbacks).toBeUndefined();
    expect(haiku.betas).toBeUndefined();
  });

  it("setzt Effort und JSON-Schema, aber keine veralteten Parameter", () => {
    const params = buildParams({ model: "claude-sonnet-5-5", system: "s", messages: [], maxTokens: 500, effort: "low", jsonSchema: { type: "object" } });
    expect(params.output_config).toEqual({ effort: "low", format: { type: "json_schema", schema: { type: "object" } } });
    expect(params).not.toHaveProperty("temperature");
    expect(params).not.toHaveProperty("thinking");
  });

  it("verwirft Text vor der Übergabe an ein Ausweichmodell", () => {
    expect(textFromContent([{ type: "thinking" }, { type: "text", text: "Hallo " }, { type: "text", text: "Welt" }])).toBe("Hallo Welt");
    expect(textFromContent([{ type: "text", text: "abgebrochen" }, { type: "fallback" }, { type: "text", text: '{"ok":true}' }])).toBe('{"ok":true}');
  });

  it("rechnet Verbrauch und Kosten", () => {
    const u = toTokenUsage({ input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: null, cache_read_input_tokens: 2000 });
    expect(u).toEqual({ inputTokens: 1000, outputTokens: 500, cacheCreationTokens: 0, cacheReadTokens: 2000 });
    // Sonnet 5.5: 2 $/M Input, 10 $/M Output, 0,10 $/M Cache-Read
    expect(estimateCostUsd("claude-sonnet-5-5", u)).toBeCloseTo(0.002 + 0.005 + 0.0002, 6);
    expect(estimateCostUsd("claude-haiku-5-5", { ...EMPTY_USAGE, inputTokens: 1_000_000 })).toBeCloseTo(0.1, 6);
    expect(priceFor("unbekanntes-modell").input).toBeGreaterThan(0);
    expect(totalTokens(addUsage(u, u))).toBe(7000);
    expect(formatUsd(0.004)).toBe("< 0,01 $");
    expect(formatUsd(1.5)).toBe("1,50 $");
    expect(formatTokens(1_250_000)).toBe("1,3 Mio.");
    expect(formatTokens(950)).toBe("950");
  });
});

describe("renderChunks", () => {
  it("setzt Seitenmarkierungen nur beim Seitenwechsel", () => {
    const text = renderChunks(
      [
        { chunk_index: 1, page_from: 3, page_to: 3, heading: null, content: "B" },
        { chunk_index: 0, page_from: 3, page_to: 3, heading: null, content: "A" },
        { chunk_index: 2, page_from: 4, page_to: 5, heading: null, content: "C" },
      ],
      "pdf",
    );
    expect(text).toBe("[Seite 3]\n\nA\n\nB\n\n[Seite 4–5]\n\nC");
  });

  it("nutzt Folien für PowerPoint und lässt Markierungen ohne Seiten weg", () => {
    expect(renderChunks([{ chunk_index: 0, page_from: 2, page_to: 2, heading: null, content: "X" }], "pptx")).toBe("[Folie 2]\n\nX");
    expect(renderChunks([{ chunk_index: 0, page_from: null, page_to: null, heading: null, content: "X" }], "docx")).toBe("X");
  });
});
