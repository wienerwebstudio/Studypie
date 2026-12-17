import { describe, expect, it } from "vitest";
import { chaptersOf, countsForSegment, filterByPages, planSegments, type ChunkMeta } from "@/lib/segments";

const chunk = (index: number, page: number | null, tokens: number, heading: string | null = null): ChunkMeta => ({
  chunk_index: index,
  page_from: page,
  page_to: page,
  heading,
  token_estimate: tokens,
});

describe("planSegments", () => {
  it("liefert nichts für leere Unterlagen und genau ein Paket für kurze", () => {
    expect(planSegments([], "pdf")).toEqual([]);
    const segments = planSegments([chunk(0, 1, 400), chunk(1, 2, 400)], "pdf");
    expect(segments).toHaveLength(1);
    expect(segments[0]).toMatchObject({ from: 0, to: 1, pageFrom: 1, pageTo: 2, tokens: 800, label: "S. 1–2" });
  });

  it("deckt alle Abschnitte lückenlos und ohne Überschneidung ab", () => {
    const chunks = Array.from({ length: 60 }, (_, i) => chunk(i, i + 1, 500));
    const segments = planSegments(chunks, "pdf", 4000);
    expect(segments.length).toBeGreaterThan(5);
    expect(segments[0]!.from).toBe(0);
    expect(segments.at(-1)!.to).toBe(59);
    for (let i = 1; i < segments.length; i += 1) expect(segments[i]!.from).toBe(segments[i - 1]!.to + 1);
    for (const segment of segments) expect(segment.tokens).toBeLessThanOrEqual(4000 * 1.15);
  });

  it("trennt bevorzugt an Kapitelgrenzen", () => {
    const chunks = [
      ...Array.from({ length: 8 }, (_, i) => chunk(i, i + 1, 1000, "1 Einführung")),
      ...Array.from({ length: 4 }, (_, i) => chunk(8 + i, 9 + i, 1000, "2 Bindung")),
    ];
    const segments = planSegments(chunks, "pdf", 10000);
    expect(segments.map((s) => [s.from, s.to])).toEqual([
      [0, 7],
      [8, 11],
    ]);
  });

  it("hängt einen winzigen Rest an das vorige Paket", () => {
    const chunks = [...Array.from({ length: 9 }, (_, i) => chunk(i, i + 1, 1000)), chunk(9, 10, 100)];
    const segments = planSegments(chunks, "pdf", 9000);
    expect(segments).toHaveLength(1);
    expect(segments[0]!.to).toBe(9);
  });

  it("beschriftet Folien und seitenlose Formate passend", () => {
    expect(planSegments([chunk(0, 1, 100), chunk(1, 3, 100)], "pptx")[0]!.label).toBe("Folie 1–3");
    expect(planSegments([chunk(0, null, 100), chunk(1, null, 100)], "docx")[0]!.label).toBe("Abschnitte 1–2");
    expect(planSegments([chunk(4, null, 100)], "docx")[0]!.label).toBe("Abschnitt 5");
  });
});

describe("Hilfsfunktionen", () => {
  it("filtert nach Seitenbereich (auch bei Abschnitten über mehrere Seiten)", () => {
    const chunks: ChunkMeta[] = [chunk(0, 1, 10), { ...chunk(1, 2, 10), page_to: 4 }, chunk(2, 5, 10), chunk(3, null, 10)];
    expect(filterByPages(chunks, 3, 4).map((c) => c.chunk_index)).toEqual([1]);
    expect(filterByPages(chunks, 5, 9).map((c) => c.chunk_index)).toEqual([2]);
    expect(filterByPages(chunks, null, null)).toHaveLength(4);
  });

  it("skaliert die Anzahl mit der Länge des Pakets", () => {
    expect(countsForSegment(9000, "normal")).toEqual({ cards: 10, questions: 7 });
    expect(countsForSegment(9000, "many").cards).toBe(16);
    const small = countsForSegment(500, "few");
    expect(small.cards).toBeGreaterThanOrEqual(3);
    expect(small.questions).toBeGreaterThanOrEqual(3);
  });

  it("fasst aufeinanderfolgende Abschnitte zu Kapiteln zusammen", () => {
    const chapters = chaptersOf([chunk(0, 1, 1, "A"), chunk(1, 2, 1, "A"), chunk(2, 3, 1, null), chunk(3, 4, 1, "B")]);
    expect(chapters).toEqual([
      { heading: "A", pageFrom: 1, pageTo: 2, from: 0, to: 1 },
      { heading: "B", pageFrom: 4, pageTo: 4, from: 3, to: 3 },
    ]);
  });
});
