import type { DocumentKind, DocumentStatus } from "@/lib/types";

export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const STORAGE_BUCKET = "documents";

const KIND_BY_EXTENSION: Record<string, { kind: DocumentKind; mime: string }> = {
  pdf: { kind: "pdf", mime: "application/pdf" },
  docx: { kind: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  pptx: { kind: "pptx", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation" },
  png: { kind: "image", mime: "image/png" },
  jpg: { kind: "image", mime: "image/jpeg" },
  jpeg: { kind: "image", mime: "image/jpeg" },
  webp: { kind: "image", mime: "image/webp" },
  gif: { kind: "image", mime: "image/gif" },
  txt: { kind: "text", mime: "text/plain" },
  md: { kind: "text", mime: "text/markdown" },
};

export const ACCEPT_ATTRIBUTE = ".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp,.gif,.txt,.md";

export function fileExtension(fileName: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(fileName.trim());
  return match ? (match[1] as string).toLowerCase() : "";
}

export function detectKind(fileName: string): { kind: DocumentKind; mime: string } | null {
  return KIND_BY_EXTENSION[fileExtension(fileName)] ?? null;
}

/** Dateiname für den Storage-Pfad: nur unkritische Zeichen, Endung bleibt erhalten. */
export function safeFileName(fileName: string): string {
  const ext = fileExtension(fileName);
  const base = fileName
    .replace(/\.[a-z0-9]+$/i, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  return `${base || "datei"}${ext ? `.${ext}` : ""}`;
}

export function titleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return (base || "Unbenannt").slice(0, 200);
}

export const KIND_LABELS: Record<DocumentKind, string> = {
  pdf: "PDF",
  docx: "Word",
  pptx: "PowerPoint",
  image: "Bild",
  text: "Text",
};

export const STATUS_LABELS: Record<DocumentStatus, string> = {
  uploaded: "Hochgeladen",
  extracting: "Text wird gelesen",
  chunking: "Wird in Abschnitte zerlegt",
  embedding: "Wird durchsuchbar gemacht",
  ready: "Bereit",
  failed: "Fehlgeschlagen",
};

export function isProcessing(status: DocumentStatus): boolean {
  return status !== "ready" && status !== "failed";
}
