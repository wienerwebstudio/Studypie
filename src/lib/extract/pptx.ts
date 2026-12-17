import JSZip from "jszip";
import type { PageText } from "@/lib/extract/chunk";

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, "&");
}

/** Text aller Absätze (<a:p>) eines Folien-XML, in Lesereihenfolge. */
export function paragraphsFromSlideXml(xml: string): string[] {
  const paragraphs: string[] = [];
  const paragraphPattern = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g;
  let match: RegExpExecArray | null;
  while ((match = paragraphPattern.exec(xml)) !== null) {
    const inner = (match[1] ?? "").replace(/<a:br\b[^>]*\/>/g, "<a:t>\n</a:t>");
    const runs = [...inner.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g)].map((run) => decodeXml(run[1] ?? ""));
    const text = runs.join("").replace(/[ \t]+/g, " ").trim();
    if (text) paragraphs.push(text);
  }
  return paragraphs;
}

function slideNumber(path: string): number {
  const match = /(\d+)\.xml$/.exec(path);
  return match ? Number(match[1]) : 0;
}

/** PowerPoint (.pptx): eine „Seite“ pro Folie, inklusive Notizen. */
export async function extractPptx(data: ArrayBuffer | Uint8Array): Promise<PageText[]> {
  const zip = await JSZip.loadAsync(data);
  const slidePaths = Object.keys(zip.files)
    .filter((path) => /^ppt\/slides\/slide\d+\.xml$/.test(path))
    .sort((a, b) => slideNumber(a) - slideNumber(b));

  const pages: PageText[] = [];
  for (const path of slidePaths) {
    const number = slideNumber(path);
    const xml = await zip.file(path)!.async("string");
    const paragraphs = paragraphsFromSlideXml(xml);

    const notesFile = zip.file(`ppt/notesSlides/notesSlide${number}.xml`);
    let notes: string[] = [];
    if (notesFile) {
      notes = paragraphsFromSlideXml(await notesFile.async("string")).filter((line) => !/^\d+$/.test(line));
    }

    const [title, ...rest] = paragraphs;
    const lines: string[] = [];
    if (title) lines.push(`# ${title}`);
    if (rest.length > 0) lines.push(rest.map((line) => `- ${line}`).join("\n"));
    if (notes.length > 0) lines.push(`Notizen: ${notes.join(" ")}`);
    pages.push({ page: number, text: lines.join("\n\n") });
  }
  return pages;
}
