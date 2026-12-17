/**
 * Reine Hilfsfunktionen für den Chat-Kontext (Quellen nummerieren, Zitate auslesen,
 * Suchanfrage bauen). Ohne Server-Abhängigkeiten → direkt testbar.
 */
import { formatSource } from "@/lib/extract/chunk";
import type { ChatSource, DocumentKind } from "@/lib/types";
import { truncate } from "@/lib/utils";

export interface ContextChunk {
  id: string;
  document_id: string;
  chunk_index: number;
  page_from: number | null;
  page_to: number | null;
  heading: string | null;
  content: string;
}

export interface ContextDocument {
  id: string;
  title: string;
  kind: DocumentKind;
  page_count: number | null;
}

export interface NumberedSource extends ChatSource {
  content: string;
  kind: DocumentKind;
  where: string;
}

/** Bis zu dieser Größe passt das ganze Fach in den (gecachten) Kontext – darüber wird gesucht. */
export const FULL_CONTEXT_TOKEN_LIMIT = 45_000;
export const FULL_CONTEXT_CHUNK_LIMIT = 400;
export const RETRIEVAL_COUNT = 8;

export function numberSources(chunks: ContextChunk[], documents: ContextDocument[]): NumberedSource[] {
  const byId = new Map(documents.map((doc) => [doc.id, doc]));
  return chunks.map((chunk, index) => {
    const doc = byId.get(chunk.document_id);
    const kind = doc?.kind ?? "pdf";
    return {
      n: index + 1,
      document_id: chunk.document_id,
      title: doc?.title ?? "Unterlage",
      page_from: chunk.page_from,
      page_to: chunk.page_to,
      excerpt: truncate(chunk.content.replace(/\s+/g, " "), 320),
      content: chunk.content,
      kind,
      where: formatSource(kind, chunk.page_from, chunk.page_to, chunk.chunk_index),
    };
  });
}

function attribute(value: string): string {
  return value.replace(/["<>\n]/g, " ").trim();
}

export function renderSources(sources: NumberedSource[]): string {
  if (sources.length === 0) return "";
  const blocks = sources.map(
    (source) => `<quelle n="${source.n}" unterlage="${attribute(source.title)}" stelle="${attribute(source.where)}">\n${source.content}\n</quelle>`,
  );
  return `<quellen>\n${blocks.join("\n")}\n</quellen>`;
}

/** Liest zitierte Quellennummern aus einer Antwort: [3], [2][5], [2, 5], [1–3]. */
export function extractCitations(text: string): number[] {
  const found: number[] = [];
  const pattern = /\[(\d{1,3}(?:\s*[,;–-]\s*\d{1,3})*)\](?!\()/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const inner = match[1] as string;
    for (const part of inner.split(/[,;]/)) {
      const range = part.trim().split(/[–-]/).map((value) => Number.parseInt(value.trim(), 10));
      const [start, end] = range;
      if (start === undefined || Number.isNaN(start)) continue;
      if (end !== undefined && !Number.isNaN(end) && end >= start && end - start <= 12) {
        for (let n = start; n <= end; n += 1) found.push(n);
      } else {
        found.push(start);
      }
    }
  }
  return [...new Set(found)];
}

/** Nur die tatsächlich zitierten Quellen – ohne den vollen Text (der wird nicht im Verlauf gespeichert). */
export function citedSources(text: string, sources: NumberedSource[]): ChatSource[] {
  const byNumber = new Map(sources.map((source) => [source.n, source]));
  return extractCitations(text)
    .map((n) => byNumber.get(n))
    .filter((source): source is NumberedSource => source !== undefined)
    .map((source) => ({
      n: source.n,
      document_id: source.document_id,
      title: source.title,
      page_from: source.page_from,
      page_to: source.page_to,
      excerpt: source.excerpt,
    }));
}

/** Suchanfrage: aktuelle Nachricht + vorige Frage (hilft bei Anschlussfragen wie „und der zweite?“). */
export function buildRetrievalQuery(previousUserMessages: string[], message: string): string {
  const current = message.trim();
  const previous = previousUserMessages[previousUserMessages.length - 1]?.trim() ?? "";
  const short = current.split(/\s+/).length <= 6;
  const combined = short && previous ? `${previous} ${current}` : current;
  return combined.slice(0, 1200);
}

/** Gleichmäßig über die Liste verteilte Auswahl (für „Frag mich ab“ ohne konkretes Thema). */
export function spreadSample<T>(items: T[], count: number): T[] {
  if (count <= 0) return [];
  if (items.length <= count) return [...items];
  const step = items.length / count;
  return Array.from({ length: count }, (_, i) => items[Math.min(items.length - 1, Math.floor(i * step + step / 2))] as T);
}

/**
 * Verlaufsfenster, das nur in 8er-Schritten weiterspringt – so bleibt der Anfang der
 * Nachrichtenliste über mehrere Runden identisch und der Prompt-Cache greift.
 */
export function historyWindow<T>(messages: T[], keep = 16, step = 8): T[] {
  if (messages.length <= keep + step) return messages;
  const start = Math.floor((messages.length - keep) / step) * step;
  return messages.slice(start);
}

export function describeDocuments(documents: ContextDocument[]): string {
  if (documents.length === 0) return "Es wurden noch keine Unterlagen hochgeladen.";
  return documents
    .map((doc, index) => {
      const size = doc.page_count ? `, ${doc.page_count} ${doc.kind === "pptx" ? "Folien" : "Seiten"}` : "";
      return `${index + 1}. „${doc.title}“ (${doc.kind.toUpperCase()}${size})`;
    })
    .join("\n");
}

/** Modelle, die Betreiber-Hinweise mitten im Gespräch (role: "system") unterstützen. */
export function supportsMidConversationSystem(model: string): boolean {
  return /^claude-(sonnet-5-5|haiku-5-5|opus-5|opus-4-8|fable-5|mythos-5)/.test(model);
}
