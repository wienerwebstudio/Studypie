/**
 * Modellwahl (siehe DECISIONS.md):
 *  - main:  Chat, Zusammenfassungen, Karteikarten, Quiz
 *  - small: Texterkennung (Vision), Chat-Titel und andere kleine Aufgaben
 */
export const MODELS = {
  get main(): string {
    return process.env.CLAUDE_MODEL_MAIN || "claude-sonnet-5-5";
  },
  get small(): string {
    return process.env.CLAUDE_MODEL_SMALL || "claude-haiku-5-5";
  },
  get ocr(): string {
    return process.env.CLAUDE_MODEL_OCR || process.env.CLAUDE_MODEL_SMALL || "claude-haiku-5-5";
  },
} as const;

export type AiFeature =
  | "chat"
  | "chat_cards"
  | "chat_title"
  | "summary"
  | "flashcards"
  | "quiz"
  | "ocr"
  | "embedding";

export const FEATURE_LABELS: Record<string, string> = {
  chat: "Chat mit Pie",
  chat_cards: "Karteikarten aus dem Chat",
  chat_title: "Chat-Titel",
  summary: "Zusammenfassungen",
  flashcards: "Karteikarten erzeugen",
  quiz: "Quizfragen erzeugen",
  ocr: "Texterkennung (Bilder/Scans)",
  embedding: "Suche (Embeddings)",
};

/** Modelle, die serverseitige Ausweichmodelle (`fallbacks`) unterstützen. */
export function supportsServerFallback(model: string): boolean {
  return !model.includes("haiku");
}
