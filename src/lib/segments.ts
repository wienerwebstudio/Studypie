import { formatSource } from "@/lib/extract/chunk";
import type { DocumentKind } from "@/lib/types";

/** Metadaten eines Abschnitts – genug, um Arbeitspakete für die KI zu planen (ohne den Text zu laden). */
export interface ChunkMeta {
  chunk_index: number;
  page_from: number | null;
  page_to: number | null;
  heading: string | null;
  token_estimate: number;
}

export interface Segment {
  /** erster und letzter chunk_index (inklusive) */
  from: number;
  to: number;
  pageFrom: number | null;
  pageTo: number | null;
  tokens: number;
  label: string;
}

/** Zielgröße eines Arbeitspakets: klein genug für schnelle, fokussierte Antworten. */
export const SEGMENT_TARGET_TOKENS = 9000;

export function segmentLabel(kind: DocumentKind, segment: Pick<Segment, "pageFrom" | "pageTo" | "from" | "to">): string {
  if (segment.pageFrom != null) return formatSource(kind, segment.pageFrom, segment.pageTo ?? segment.pageFrom);
  return segment.from === segment.to ? `Abschnitt ${segment.from + 1}` : `Abschnitte ${segment.from + 1}–${segment.to + 1}`;
}

/** Schneidet eine Unterlage in Arbeitspakete – bevorzugt an Überschriften-Wechseln. */
export function planSegments(chunks: ChunkMeta[], kind: DocumentKind, targetTokens: number = SEGMENT_TARGET_TOKENS): Segment[] {
  const sorted = [...chunks].sort((a, b) => a.chunk_index - b.chunk_index);
  const segments: Segment[] = [];
  let current: ChunkMeta[] = [];
  let tokens = 0;

  const flush = () => {
    if (current.length === 0) return;
    const first = current[0] as ChunkMeta;
    const last = current[current.length - 1] as ChunkMeta;
    const pages = current.flatMap((c) => [c.page_from, c.page_to]).filter((p): p is number => p != null);
    const base = {
      from: first.chunk_index,
      to: last.chunk_index,
      pageFrom: pages.length > 0 ? Math.min(...pages) : null,
      pageTo: pages.length > 0 ? Math.max(...pages) : null,
      tokens,
    };
    segments.push({ ...base, label: segmentLabel(kind, base) });
    current = [];
    tokens = 0;
  };

  for (const chunk of sorted) {
    const previous = current[current.length - 1];
    const headingChanged = previous != null && chunk.heading !== previous.heading;
    const overTarget = tokens + chunk.token_estimate > targetTokens;
    // Ab 70 % Füllung lieber an einer Überschrift trennen als mitten im Kapitel.
    if (current.length > 0 && (overTarget || (headingChanged && tokens >= targetTokens * 0.7))) flush();
    current.push(chunk);
    tokens += chunk.token_estimate;
  }
  flush();

  // Ein sehr kleiner Rest wird an das vorige Paket gehängt.
  if (segments.length >= 2) {
    const last = segments[segments.length - 1] as Segment;
    const before = segments[segments.length - 2] as Segment;
    if (last.tokens < targetTokens * 0.15) {
      const merged = {
        from: before.from,
        to: last.to,
        pageFrom: before.pageFrom ?? last.pageFrom,
        pageTo: last.pageTo ?? before.pageTo,
        tokens: before.tokens + last.tokens,
      };
      segments.splice(segments.length - 2, 2, { ...merged, label: segmentLabel(kind, merged) });
    }
  }
  return segments;
}

/** Beschränkt die Abschnitte auf einen Seitenbereich (für „nur Kapitel X“). */
export function filterByPages(chunks: ChunkMeta[], pageFrom: number | null, pageTo: number | null): ChunkMeta[] {
  if (pageFrom == null && pageTo == null) return chunks;
  const from = pageFrom ?? 1;
  const to = pageTo ?? Number.MAX_SAFE_INTEGER;
  return chunks.filter((chunk) => {
    if (chunk.page_from == null) return false;
    const end = chunk.page_to ?? chunk.page_from;
    return end >= from && chunk.page_from <= to;
  });
}

export type Density = "few" | "normal" | "many";

const BASE_COUNTS: Record<Density, { cards: number; questions: number }> = {
  few: { cards: 5, questions: 4 },
  normal: { cards: 10, questions: 7 },
  many: { cards: 16, questions: 12 },
};

/** Wie viele Karten/Fragen ein Arbeitspaket bekommt – skaliert mit seiner Länge. */
export function countsForSegment(tokens: number, density: Density, targetTokens: number = SEGMENT_TARGET_TOKENS): { cards: number; questions: number } {
  const base = BASE_COUNTS[density];
  const ratio = Math.min(1, Math.max(0.3, tokens / targetTokens));
  return {
    cards: Math.max(3, Math.round(base.cards * ratio)),
    questions: Math.max(3, Math.round(base.questions * ratio)),
  };
}

export interface Chapter {
  heading: string;
  pageFrom: number | null;
  pageTo: number | null;
  from: number;
  to: number;
}

/** Kapitelübersicht aus den erkannten Überschriften (für die Auswahl „nur dieses Kapitel“). */
export function chaptersOf(chunks: ChunkMeta[]): Chapter[] {
  const chapters: Chapter[] = [];
  for (const chunk of [...chunks].sort((a, b) => a.chunk_index - b.chunk_index)) {
    if (!chunk.heading) continue;
    const last = chapters[chapters.length - 1];
    if (last && last.heading === chunk.heading) {
      last.to = chunk.chunk_index;
      last.pageTo = chunk.page_to ?? last.pageTo;
    } else {
      chapters.push({
        heading: chunk.heading,
        pageFrom: chunk.page_from,
        pageTo: chunk.page_to,
        from: chunk.chunk_index,
        to: chunk.chunk_index,
      });
    }
  }
  return chapters;
}
