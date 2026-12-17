import { describe, expect, it } from "vitest";
import {
  buildRetrievalQuery,
  citedSources,
  describeDocuments,
  extractCitations,
  historyWindow,
  numberSources,
  renderSources,
  spreadSample,
  supportsMidConversationSystem,
  type ContextChunk,
  type ContextDocument,
} from "@/lib/ai/chat-context";
import { CHAT_MODE_INSTRUCTIONS, CHAT_MODE_META, CHAT_MODES, CHAT_SYSTEM_PROMPT } from "@/lib/ai/prompts";

const documents: ContextDocument[] = [
  { id: "d1", title: 'Skript "Bindung" <final>', kind: "pdf", page_count: 40 },
  { id: "d2", title: "Folien VO 3", kind: "pptx", page_count: 22 },
];
const chunks: ContextChunk[] = [
  { id: "c1", document_id: "d1", chunk_index: 0, page_from: 3, page_to: 4, heading: null, content: "Bowlby beschreibt die Bindungstheorie.   Mit   Leerraum." },
  { id: "c2", document_id: "d2", chunk_index: 5, page_from: 7, page_to: 7, heading: "Ainsworth", content: "Fremde-Situations-Test" },
  { id: "c3", document_id: "weg", chunk_index: 2, page_from: null, page_to: null, heading: null, content: "Ohne Seite" },
];

describe("Quellen nummerieren und darstellen", () => {
  const sources = numberSources(chunks, documents);

  it("nummeriert fortlaufend ab 1 und beschriftet Seite/Folie/Abschnitt", () => {
    expect(sources.map((s) => s.n)).toEqual([1, 2, 3]);
    expect(sources[0]!.where).toBe("S. 3–4");
    expect(sources[1]!.where).toBe("Folie 7");
    expect(sources[2]!.where).toBe("Abschnitt 3");
    expect(sources[2]!.title).toBe("Unterlage");
    expect(sources[0]!.excerpt).toBe("Bowlby beschreibt die Bindungstheorie. Mit Leerraum.");
  });

  it("rendert <quelle>-Blöcke und entschärft Sonderzeichen in Attributen", () => {
    const text = renderSources(sources);
    expect(text.startsWith("<quellen>")).toBe(true);
    expect(text).toContain('<quelle n="2" unterlage="Folien VO 3" stelle="Folie 7">');
    expect(text).toContain('unterlage="Skript  Bindung   final"');
    expect(renderSources([])).toBe("");
  });

  it("ist deterministisch (Voraussetzung für Prompt Caching)", () => {
    expect(renderSources(numberSources(chunks, documents))).toBe(renderSources(numberSources(chunks, documents)));
  });
});

describe("Zitate auslesen", () => {
  it("erkennt einzelne, mehrere und Bereichs-Zitate", () => {
    expect(extractCitations("Bowlby [3] und Ainsworth [2][5]. Siehe auch [7, 9] sowie [11–13].")).toEqual([3, 2, 5, 7, 9, 11, 12, 13]);
  });

  it("zählt jede Quelle nur einmal und ignoriert Markdown-Links und Nicht-Zahlen", () => {
    expect(extractCitations("A [1]. B [1]. [Link](https://x.y) [x] [1](https://x.y)")).toEqual([1]);
    expect(extractCitations("Keine Quellen hier.")).toEqual([]);
  });

  it("gibt nur zitierte, existierende Quellen zurück – ohne Volltext", () => {
    const sources = numberSources(chunks, documents);
    const cited = citedSources("Laut Skript [1]. Erfunden [99]. Folien [2].", sources);
    expect(cited.map((s) => s.n)).toEqual([1, 2]);
    expect(cited[0]).not.toHaveProperty("content");
    expect(cited[0]).toMatchObject({ document_id: "d1", page_from: 3, page_to: 4 });
  });
});

describe("Suche und Verlauf", () => {
  it("ergänzt kurze Anschlussfragen um die vorige Frage", () => {
    expect(buildRetrievalQuery(["Was ist die Bindungstheorie?"], "Und wer noch?")).toBe("Was ist die Bindungstheorie? Und wer noch?");
    expect(buildRetrievalQuery(["Alt"], "Erkläre mir bitte ausführlich die vier Stadien nach Piaget")).toBe(
      "Erkläre mir bitte ausführlich die vier Stadien nach Piaget",
    );
    expect(buildRetrievalQuery([], "Hallo")).toBe("Hallo");
  });

  it("zieht eine gleichmäßig verteilte Stichprobe", () => {
    const items = Array.from({ length: 100 }, (_, i) => i);
    const sample = spreadSample(items, 4);
    expect(sample).toEqual([12, 37, 62, 87]);
    expect(spreadSample([1, 2], 5)).toEqual([1, 2]);
    expect(spreadSample(items, 0)).toEqual([]);
  });

  it("verschiebt das Verlaufsfenster nur in Schritten (stabiler Cache-Präfix)", () => {
    const list = (n: number) => Array.from({ length: n }, (_, i) => i);
    expect(historyWindow(list(10))).toHaveLength(10);
    expect(historyWindow(list(24))).toHaveLength(24);
    // 25–32 Nachrichten: Fenster beginnt jeweils an derselben Stelle
    expect(historyWindow(list(25))[0]).toBe(8);
    expect(historyWindow(list(31))[0]).toBe(8);
    expect(historyWindow(list(32))[0]).toBe(16);
    expect(historyWindow(list(40)).length).toBeGreaterThanOrEqual(16);
  });

  it("beschreibt die Unterlagen eines Fachs", () => {
    expect(describeDocuments([])).toMatch(/noch keine Unterlagen/);
    expect(describeDocuments(documents)).toContain("2. „Folien VO 3“ (PPTX, 22 Folien)");
  });
});

describe("Chat-Modi", () => {
  it("jeder Modus hat Beschriftung und Platzhalter; Text-Modi haben Anweisungen", () => {
    for (const mode of CHAT_MODES) {
      expect(CHAT_MODE_META[mode].label.length).toBeGreaterThan(3);
      expect(CHAT_MODE_META[mode].placeholder.length).toBeGreaterThan(3);
    }
    expect(Object.keys(CHAT_MODE_INSTRUCTIONS).sort()).toEqual(["compare", "explain", "quiz", "summarize"]);
    expect(CHAT_MODE_INSTRUCTIONS.quiz).toContain("genau EINE Frage");
  });

  it("der Systemprompt verlangt Quellenangaben und Ehrlichkeit bei fehlendem Stoff", () => {
    expect(CHAT_SYSTEM_PROMPT).toContain("Quellennummer");
    expect(CHAT_SYSTEM_PROMPT).toContain("Dazu steht in deinen Unterlagen nichts");
    // keine veränderlichen Inhalte (Datum o. Ä.), sonst greift der Cache nicht
    expect(CHAT_SYSTEM_PROMPT).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it("kennt die Modelle mit System-Nachrichten mitten im Gespräch", () => {
    expect(supportsMidConversationSystem("claude-sonnet-5-5")).toBe(true);
    expect(supportsMidConversationSystem("claude-haiku-5-5")).toBe(true);
    expect(supportsMidConversationSystem("claude-sonnet-5")).toBe(false);
    expect(supportsMidConversationSystem("claude-sonnet-4-6")).toBe(false);
  });
});
