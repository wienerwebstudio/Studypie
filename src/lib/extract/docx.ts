import type { PageText } from "@/lib/extract/chunk";

/** Wandelt das von mammoth erzeugte HTML in schlichten Text mit Markdown-Überschriften um. */
export function htmlToStructuredText(html: string): string {
  const withBreaks = html
    .replace(/<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level: string, inner: string) => `\n\n${"#".repeat(Number(level))} ${inner}\n\n`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, inner: string) => `\n- ${inner}`)
    .replace(/<\/(ul|ol)>/gi, "\n\n")
    .replace(/<\/t[dh]>\s*<t[dh][^>]*>/gi, " | ")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/table>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n");
  return withBreaks
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Word (.docx) – kennt keine festen Seiten, daher page = null (Quellen heißen dann „Abschnitt n“). */
export async function extractDocx(data: ArrayBuffer): Promise<PageText[]> {
  const mammoth = await import("mammoth");
  const result = await mammoth.convertToHtml({ arrayBuffer: data });
  const text = htmlToStructuredText(result.value);
  return text ? [{ page: null, text }] : [];
}
