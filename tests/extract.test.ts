import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { detectKind, safeFileName, titleFromFileName } from "@/lib/documents";
import { textFromPdfItems } from "@/lib/extract/browser";
import { chunkPages, detectHeading, estimateTokens, formatSource, normalizeText, splitSentences } from "@/lib/extract/chunk";
import { htmlToStructuredText } from "@/lib/extract/docx";
import { extractPptx, paragraphsFromSlideXml } from "@/lib/extract/pptx";

const LOREM =
  "Die Bindungstheorie beschreibt das angeborene Bedürfnis des Menschen, enge emotionale Beziehungen aufzubauen. " +
  "John Bowlby entwickelte sie ab den 1950er-Jahren. Mary Ainsworth untersuchte Bindungsmuster mit dem Fremde-Situations-Test. ";

describe("normalizeText", () => {
  it("zieht Silbentrennungen zusammen und räumt Leerraum auf", () => {
    expect(normalizeText("Entwick-\nlung  der\tBindung\r\n\r\n\r\n\r\nNeu")).toBe("Entwicklung der Bindung\n\nNeu");
  });

  it("lässt echte Bindestriche (Großbuchstabe danach) stehen", () => {
    expect(normalizeText("Fremde-\nSituations-Test")).toBe("Fremde-\nSituations-Test");
  });
});

describe("detectHeading", () => {
  it("erkennt nummerierte, Markdown- und Kapitelüberschriften", () => {
    expect(detectHeading("2.1 Bindungstheorie")).toBe("2.1 Bindungstheorie");
    expect(detectHeading("# Kognitive Entwicklung")).toBe("Kognitive Entwicklung");
    expect(detectHeading("Kapitel 3 Psychoanalyse")).toBe("Kapitel 3 Psychoanalyse");
    expect(detectHeading("ENTWICKLUNGSAUFGABEN NACH HAVIGHURST")).toBe("ENTWICKLUNGSAUFGABEN NACH HAVIGHURST");
  });

  it("hält normale Sätze nicht für Überschriften", () => {
    expect(detectHeading("Bowlby entwickelte die Bindungstheorie.")).toBeNull();
    expect(detectHeading("1. Die sensomotorische Phase dauert etwa bis zum zweiten Lebensjahr,")).toBeNull();
    expect(detectHeading("ok")).toBeNull();
  });
});

describe("splitSentences", () => {
  it("trennt an Satzenden, aber nicht an Abkürzungen", () => {
    const sentences = splitSentences("Das zeigt z. B. Piaget (vgl. S. 12). Danach folgt Erikson. Ende");
    expect(sentences).toEqual(["Das zeigt z. B. Piaget (vgl. S. 12).", "Danach folgt Erikson.", "Ende"]);
  });

  it("trennt nach Jahreszahlen am Satzende", () => {
    expect(splitSentences("Bowlby veröffentlichte 1969. Ainsworth folgte 1978.")).toEqual([
      "Bowlby veröffentlichte 1969.",
      "Ainsworth folgte 1978.",
    ]);
  });
});

describe("chunkPages", () => {
  it("liefert leere Liste für leere Eingabe", () => {
    expect(chunkPages([])).toEqual([]);
    expect(chunkPages([{ page: 1, text: "   \n\n " }])).toEqual([]);
  });

  it("merkt sich Seitenbereiche und nummeriert fortlaufend", () => {
    const pages = Array.from({ length: 6 }, (_, i) => ({ page: i + 1, text: LOREM.repeat(4) }));
    const chunks = chunkPages(pages, { targetChars: 1200, maxChars: 1800 });
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.map((c) => c.chunk_index)).toEqual(chunks.map((_, i) => i));
    expect(chunks[0]!.page_from).toBe(1);
    expect(chunks.at(-1)!.page_to).toBe(6);
    for (const chunk of chunks) {
      expect(chunk.page_from).not.toBeNull();
      expect(chunk.page_to!).toBeGreaterThanOrEqual(chunk.page_from!);
      expect(chunk.token_estimate).toBe(estimateTokens(chunk.content));
    }
  });

  it("überschreitet die Obergrenze nie wesentlich (nur um die Überlappung)", () => {
    const pages = [{ page: 1, text: LOREM.repeat(60) }];
    const chunks = chunkPages(pages, { targetChars: 1000, maxChars: 1500, overlapChars: 200 });
    for (const chunk of chunks) expect(chunk.content.length).toBeLessThanOrEqual(1500 + 200 + 2);
  });

  it("verliert keinen Text", () => {
    const words = Array.from({ length: 900 }, (_, i) => `wort${i}`);
    const text = words.join(" ").replace(/(wort\d+ wort\d+ wort\d+ wort\d+ wort\d+ wort\d+ wort\d+)/g, "$1.");
    const chunks = chunkPages([{ page: 1, text }], { targetChars: 600, maxChars: 900, overlapChars: 0 });
    const joined = chunks.map((c) => c.content).join(" ");
    for (const word of words) expect(joined).toContain(word);
  });

  it("schneidet überlange Sätze an Wortgrenzen statt mitten im Wort", () => {
    const words = Array.from({ length: 700 }, (_, i) => `begriff${i}`);
    const chunks = chunkPages([{ page: 1, text: words.join(" ") }], { targetChars: 500, maxChars: 800, overlapChars: 0 });
    const seen = new Set(chunks.flatMap((c) => c.content.split(/\s+/)));
    for (const word of words) expect(seen.has(word)).toBe(true);
  });

  it("übernimmt Überschriften und beginnt bei neuen Abschnitten einen neuen Chunk", () => {
    const pages = [
      { page: 1, text: `1 Einführung\n\n${LOREM.repeat(5)}\n\n2 Bindungstheorie\n\n${LOREM.repeat(5)}` },
      { page: 2, text: LOREM.repeat(3) },
    ];
    const chunks = chunkPages(pages, { targetChars: 1500, maxChars: 2200 });
    expect(chunks[0]!.heading).toBe("1 Einführung");
    const second = chunks.find((c) => c.heading === "2 Bindungstheorie");
    expect(second).toBeDefined();
    expect(second!.content.startsWith("2 Bindungstheorie")).toBe(true);
    expect(chunks.at(-1)!.heading).toBe("2 Bindungstheorie");
    expect(chunks.at(-1)!.page_to).toBe(2);
  });

  it("setzt den Index bei Teillieferungen fort", () => {
    const chunks = chunkPages([{ page: 9, text: LOREM }], { startIndex: 42 });
    expect(chunks[0]!.chunk_index).toBe(42);
  });

  it("kommt mit Formaten ohne Seiten zurecht (DOCX)", () => {
    const chunks = chunkPages([{ page: null, text: LOREM.repeat(3) }]);
    expect(chunks[0]!.page_from).toBeNull();
    expect(chunks[0]!.page_to).toBeNull();
  });

  it("teilt überlange Absätze ohne Satzzeichen notfalls hart", () => {
    const chunks = chunkPages([{ page: 1, text: "x".repeat(7000) }], { targetChars: 1000, maxChars: 1500, overlapChars: 0 });
    expect(chunks.length).toBeGreaterThanOrEqual(5);
    expect(chunks.every((c) => c.content.length <= 1500)).toBe(true);
  });
});

describe("formatSource", () => {
  it("formatiert Seiten, Folien und Abschnitte", () => {
    expect(formatSource("pdf", 12, 12)).toBe("S. 12");
    expect(formatSource("pdf", 12, 14)).toBe("S. 12–14");
    expect(formatSource("pptx", 3, 3)).toBe("Folie 3");
    expect(formatSource("docx", null, null, 4)).toBe("Abschnitt 5");
    expect(formatSource("docx", null, null)).toBe("");
  });
});

describe("PDF-Textfragmente", () => {
  it("setzt Zeilen und Absätze aus Fragmenten zusammen", () => {
    const text = textFromPdfItems([
      { str: "Bindungs", transform: [1, 0, 0, 1, 0, 700], height: 12 },
      { str: "theorie", transform: [1, 0, 0, 1, 50, 700], height: 12, hasEOL: true },
      { str: "nach Bowlby", transform: [1, 0, 0, 1, 0, 686], height: 12, hasEOL: true },
      { str: "Neuer Absatz", transform: [1, 0, 0, 1, 0, 640], height: 12, hasEOL: true },
    ]);
    expect(text).toBe("Bindungs theorie\nnach Bowlby\n\nNeuer Absatz");
  });

  it("erkennt Zeilenwechsel auch ohne hasEOL an der Grundlinie", () => {
    const text = textFromPdfItems([
      { str: "Zeile eins", transform: [1, 0, 0, 1, 0, 500], height: 10 },
      { str: "Zeile zwei", transform: [1, 0, 0, 1, 0, 488], height: 10 },
    ]);
    expect(text).toBe("Zeile eins\nZeile zwei");
  });
});

describe("DOCX (mammoth-HTML → Text)", () => {
  it("behält Überschriften, Listen und Tabellen als Struktur", () => {
    const text = htmlToStructuredText(
      "<h1>Abwehrmechanismen</h1><p>Nach <strong>Anna Freud</strong> &amp; Kolleg:innen.</p><ul><li>Verdrängung</li><li>Projektion</li></ul><table><tr><td>Begriff</td><td>Beispiel</td></tr></table>",
    );
    expect(text).toContain("# Abwehrmechanismen");
    expect(text).toContain("Nach Anna Freud & Kolleg:innen.");
    expect(text).toContain("- Verdrängung\n- Projektion");
    expect(text).toContain("Begriff | Beispiel");
    expect(detectHeading(text.split("\n")[0]!)).toBe("Abwehrmechanismen");
  });
});

describe("PPTX", () => {
  const slide = (paragraphs: string[]) =>
    `<p:sld xmlns:a="a" xmlns:p="p"><p:cSld><p:spTree>${paragraphs
      .map((p) => `<p:sp><p:txBody><a:p><a:r><a:t>${p}</a:t></a:r></a:p></p:txBody></p:sp>`)
      .join("")}</p:spTree></p:cSld></p:sld>`;

  it("liest Absätze aus Folien-XML (inkl. Entities und mehreren Runs)", () => {
    const xml = `<a:p><a:r><a:t>Piaget &amp; </a:t></a:r><a:r><a:t>Inhelder</a:t></a:r></a:p><a:p><a:endParaRPr/></a:p><a:p><a:r><a:t>Stadien</a:t></a:r></a:p>`;
    expect(paragraphsFromSlideXml(xml)).toEqual(["Piaget & Inhelder", "Stadien"]);
  });

  it("liefert eine Seite pro Folie in der richtigen Reihenfolge, mit Notizen", async () => {
    const zip = new JSZip();
    zip.file("ppt/slides/slide10.xml", slide(["Zehnte Folie", "Punkt A"]));
    zip.file("ppt/slides/slide2.xml", slide(["Zweite Folie"]));
    zip.file("ppt/slides/slide1.xml", slide(["Kognitive Entwicklung", "Assimilation", "Akkommodation"]));
    zip.file("ppt/notesSlides/notesSlide1.xml", slide(["Beispiel aus der Vorlesung nennen", "1"]));
    zip.file("ppt/slides/_rels/slide1.xml.rels", "<x/>");
    const pages = await extractPptx(await zip.generateAsync({ type: "uint8array" }));

    expect(pages.map((p) => p.page)).toEqual([1, 2, 10]);
    expect(pages[0]!.text).toBe("# Kognitive Entwicklung\n\n- Assimilation\n- Akkommodation\n\nNotizen: Beispiel aus der Vorlesung nennen");
    expect(pages[2]!.text).toContain("# Zehnte Folie");

    const chunks = chunkPages(pages);
    expect(chunks[0]!.heading).toBe("Kognitive Entwicklung");
    expect(formatSource("pptx", chunks[0]!.page_from, chunks[0]!.page_from)).toBe("Folie 1");
  });
});

describe("Dateinamen", () => {
  it("erkennt erlaubte Formate", () => {
    expect(detectKind("Skript.PDF")?.kind).toBe("pdf");
    expect(detectKind("folien.pptx")?.kind).toBe("pptx");
    expect(detectKind("mitschrift.jpeg")?.kind).toBe("image");
    expect(detectKind("alt.doc")).toBeNull();
    expect(detectKind("virus.exe")).toBeNull();
    expect(detectKind("ohne-endung")).toBeNull();
  });

  it("macht Dateinamen sicher für den Storage-Pfad", () => {
    expect(safeFileName("Übung 3 – Prüfungsfragen (final).pdf")).toBe("Ubung-3-Prufungsfragen-final.pdf");
    expect(safeFileName("../../etc/passwd.PDF")).toBe("etc-passwd.pdf");
    expect(safeFileName("💗.png")).toBe("datei.png");
    expect(safeFileName("Straße.docx")).toBe("Strasse.docx");
  });

  it("leitet einen lesbaren Titel ab", () => {
    expect(titleFromFileName("VO_Entwicklungspsychologie-Teil_2.pdf")).toBe("VO Entwicklungspsychologie Teil 2");
  });
});
