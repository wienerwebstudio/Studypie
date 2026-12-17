/**
 * Zerlegt extrahierten Text in Abschnitte („Chunks“) mit Seitenangabe.
 * Reine Funktionen – laufen im Browser, auf dem Server und in Tests.
 */

export interface PageText {
  /** 1-basierte Seiten-/Foliennummer; null, wenn das Format keine Seiten kennt (DOCX, Text). */
  page: number | null;
  text: string;
}

export interface TextChunk {
  chunk_index: number;
  page_from: number | null;
  page_to: number | null;
  heading: string | null;
  content: string;
  token_estimate: number;
}

export interface ChunkOptions {
  /** Zielgröße eines Abschnitts in Zeichen. */
  targetChars?: number;
  /** Harte Obergrenze. */
  maxChars?: number;
  /** Überlappung: der letzte Satz des vorigen Abschnitts wird vorangestellt, wenn er kürzer ist. */
  overlapChars?: number;
  startIndex?: number;
}

const DEFAULTS = { targetChars: 1600, maxChars: 2400, overlapChars: 220 };

/** Grobe Token-Schätzung für deutschen Text (~3,3 Zeichen pro Token). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.3);
}

export function normalizeText(raw: string): string {
  return (
    raw
      .replace(/\r\n?/g, "\n")
      .replace(/\u00ad/g, "") // weiche Trennstriche
      .replace(/[\u200b\ufeff]/g, "")
      // Silbentrennung am Zeilenende zusammenziehen: „Entwick-\nlung“ → „Entwicklung“
      .replace(/([a-zäöüß])-\n([a-zäöüß])/g, "$1$2")
      .replace(/[ \t\u00a0]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

const HEADING_PATTERNS = [
  /^#{1,4}\s+\S/, // Markdown-Überschrift (DOCX-/OCR-Extraktion)
  /^(kapitel|abschnitt|teil|lektion|einheit|vorlesung|modul)\s+[\divxlc]+\b/i,
  /^\d{1,2}(\.\d{1,2}){0,3}\.?\s+[A-ZÄÖÜ]/, // „2.1 Bindungstheorie“
];

export function detectHeading(line: string): string | null {
  const text = line.trim();
  if (text.length < 3 || text.length > 110) return null;
  if (/[.!?;,:]$/.test(text) && !/^#{1,4}\s/.test(text)) return null;
  if (HEADING_PATTERNS.some((pattern) => pattern.test(text))) {
    return text.replace(/^#{1,4}\s+/, "").trim();
  }
  // KOMPLETT GROSS geschriebene, kurze Zeile
  const letters = text.replace(/[^A-Za-zÄÖÜäöüß]/g, "");
  if (letters.length >= 4 && text.length <= 70 && letters === letters.toUpperCase() && /\s|[A-ZÄÖÜ]{4,}/.test(text)) {
    return text;
  }
  return null;
}

export function splitSentences(text: string): string[] {
  const parts = text.match(/[^.!?…]+(?:[.!?…]+["”“)\]]*|$)\s*/g);
  if (!parts) return [text];
  const sentences: string[] = [];
  for (const part of parts) {
    const piece = part.trim();
    if (!piece) continue;
    const previous = sentences[sentences.length - 1];
    // Abkürzungen („z. B.“, „vgl.“, „S.“, „Abb.“) und Initialen nicht als Satzende werten.
    if (previous && /(?:\b(?:z|B|vgl|bzw|ca|etc|usw|u\.a|d\.h|Abb|Tab|S|Nr|Dr|Prof|Hrsg|Aufl|Bd|ebd|et al|ff?|[A-Z])\.)$/.test(previous)) {
      sentences[sentences.length - 1] = `${previous} ${piece}`;
    } else {
      sentences.push(piece);
    }
  }
  return sentences;
}

/** Letzter Ausweg: an Wortgrenzen schneiden (oder mitten im Wort, wenn es keine gibt). */
function hardSplit(text: string, maxChars: number): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > maxChars) {
    const space = rest.lastIndexOf(" ", maxChars);
    const cut = space > maxChars * 0.5 ? space : maxChars;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** Teilt einen überlangen Absatz an Satzgrenzen (notfalls hart). */
function splitLongParagraph(paragraph: string, maxChars: number): string[] {
  if (paragraph.length <= maxChars) return [paragraph];
  const out: string[] = [];
  let current = "";
  for (const sentence of splitSentences(paragraph)) {
    if (sentence.length > maxChars) {
      if (current) {
        out.push(current);
        current = "";
      }
      out.push(...hardSplit(sentence, maxChars));
      continue;
    }
    if (current && current.length + sentence.length + 1 > maxChars) {
      out.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current) out.push(current);
  return out;
}

interface Block {
  page: number | null;
  text: string;
  heading: string | null;
}

function toBlocks(pages: PageText[], maxChars: number): Block[] {
  const blocks: Block[] = [];
  let heading: string | null = null;
  for (const page of pages) {
    const text = normalizeText(page.text);
    if (!text) continue;
    for (const paragraph of text.split(/\n{2,}/)) {
      const lines = paragraph.split("\n").map((line) => line.trim()).filter(Boolean);
      if (lines.length === 0) continue;
      const first = lines[0] as string;
      const detected = detectHeading(first);
      let body = lines;
      if (detected) {
        heading = detected;
        body = lines.slice(1);
        // Die Überschrift bleibt als eigene Zeile im Text erhalten (gut für die Suche).
        if (body.length === 0) {
          blocks.push({ page: page.page, text: detected, heading });
          continue;
        }
        body = [detected, ...body];
      }
      const joined = body.join(detected ? "\n" : " ").replace(/ {2,}/g, " ");
      for (const piece of splitLongParagraph(joined, maxChars)) {
        blocks.push({ page: page.page, text: piece, heading });
      }
    }
  }
  return blocks;
}

function tail(text: string, overlapChars: number): string {
  if (overlapChars <= 0) return "";
  const sentences = splitSentences(text);
  const last = sentences[sentences.length - 1] ?? "";
  return last.length > 0 && last.length <= overlapChars && sentences.length > 1 ? last : "";
}

export function chunkPages(pages: PageText[], options: ChunkOptions = {}): TextChunk[] {
  const targetChars = options.targetChars ?? DEFAULTS.targetChars;
  const maxChars = Math.max(options.maxChars ?? DEFAULTS.maxChars, targetChars);
  const overlapChars = options.overlapChars ?? DEFAULTS.overlapChars;
  const blocks = toBlocks(pages, maxChars);
  const chunks: TextChunk[] = [];
  let index = options.startIndex ?? 0;

  let parts: string[] = [];
  let length = 0;
  let pageFrom: number | null = null;
  let pageTo: number | null = null;
  let heading: string | null = null;
  let carry = "";

  const flush = () => {
    if (parts.length === 0) return;
    const body = parts.join("\n\n").trim();
    if (!body) {
      parts = [];
      length = 0;
      return;
    }
    const content = carry ? `${carry}\n\n${body}` : body;
    chunks.push({
      chunk_index: index,
      page_from: pageFrom,
      page_to: pageTo,
      heading,
      content,
      token_estimate: estimateTokens(content),
    });
    index += 1;
    carry = tail(body, overlapChars);
    parts = [];
    length = 0;
    pageFrom = null;
    pageTo = null;
  };

  for (const block of blocks) {
    const startsNewSection = block.heading !== heading && parts.length > 0 && length >= targetChars * 0.35;
    const wouldOverflow = parts.length > 0 && length + block.text.length + 2 > maxChars;
    const reachedTarget = parts.length > 0 && length >= targetChars;
    if (startsNewSection || wouldOverflow || reachedTarget) {
      flush();
      if (startsNewSection) carry = "";
    }
    if (parts.length === 0) {
      heading = block.heading;
      pageFrom = block.page;
    }
    parts.push(block.text);
    length += block.text.length + 2;
    pageTo = block.page;
  }
  flush();
  return chunks;
}

/** „S. 12“, „S. 12–14“, „Folie 3“ oder „Abschnitt 5“ – für Quellenangaben. */
export function formatSource(
  kind: "pdf" | "docx" | "pptx" | "image" | "text" | null | undefined,
  pageFrom: number | null,
  pageTo: number | null,
  chunkIndex?: number,
): string {
  if (pageFrom == null) return chunkIndex != null ? `Abschnitt ${chunkIndex + 1}` : "";
  const unit = kind === "pptx" ? "Folie" : "S.";
  if (pageTo != null && pageTo !== pageFrom) return `${unit} ${pageFrom}–${pageTo}`;
  return `${unit} ${pageFrom}`;
}
