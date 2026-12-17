"use client";

/**
 * Textextraktion im Browser (siehe DECISIONS.md: so gibt es keine Server-Timeouts,
 * keine Upload-Größenlimits der Serverfunktionen und einen echten Fortschrittsbalken).
 */
import type { PageText } from "@/lib/extract/chunk";
import type { DocumentKind } from "@/lib/types";

export interface ExtractProgress {
  stage: "extracting" | "ocr";
  current: number;
  total: number;
}

export interface ExtractOptions {
  title: string;
  onProgress?: (progress: ExtractProgress) => void;
  signal?: AbortSignal;
}

export interface ExtractResult {
  pages: PageText[];
  pageCount: number | null;
  ocrPages: number;
}

/** Ab so wenig Text auf einer PDF-Seite gehen wir von einem Scan aus und nutzen Claude Vision. */
const MIN_TEXT_CHARS_PER_PAGE = 40;
const MAX_IMAGE_EDGE = 1568;
/** Schutz vor versehentlich riesigen Scan-PDFs (Kosten!). */
export const MAX_OCR_PAGES = 400;

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("Abgebrochen", "AbortError");
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Die Datei konnte nicht gelesen werden."));
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.readAsDataURL(blob);
  });
}

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Das Bild konnte nicht umgewandelt werden."))),
      "image/jpeg",
      0.85,
    );
  });
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Keine Verbindung. Prüf bitte dein Internet und versuch es noch einmal.", 0, "network");
  }
  const json = (await response.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
  if (!response.ok) {
    throw new ApiError(json?.error ?? "Da ist etwas schiefgegangen.", response.status, json?.code ?? "error");
  }
  return json as T;
}

async function ocrImage(blob: Blob, options: ExtractOptions, page?: number): Promise<string> {
  const image = await blobToBase64(blob);
  const result = await postJson<{ text: string }>(
    "/api/ai/ocr",
    { image, mediaType: "image/jpeg", documentTitle: options.title, page },
    options.signal,
  );
  return result.text;
}

/** Bild verkleinern (max. 1568 px Kantenlänge) und als JPEG liefern. */
async function imageToJpeg(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Das Bild konnte nicht verarbeitet werden.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvasToJpeg(canvas);
}

interface PdfTextItem {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
  height?: number;
}

/** Baut aus den Textfragmenten einer PDF-Seite Zeilen und Absätze. */
export function textFromPdfItems(items: PdfTextItem[]): string {
  const lines: string[] = [];
  let current = "";
  let lastY: number | null = null;
  let lastHeight = 0;

  const pushLine = (y: number | null, height: number) => {
    const line = current.replace(/\s+/g, " ").trim();
    current = "";
    if (!line) return;
    if (lastY != null && y != null) {
      const gap = Math.abs(lastY - y);
      const lineHeight = Math.max(height, lastHeight, 1);
      if (gap > lineHeight * 1.9) lines.push("");
    }
    lines.push(line);
    lastY = y;
    lastHeight = height;
  };

  let lineY: number | null = null;
  let lineHeight = 0;
  for (const item of items) {
    if (typeof item.str !== "string") continue;
    const y = item.transform?.[5] ?? null;
    const height = item.height ?? 0;
    // Neue Zeile, wenn sich die Grundlinie deutlich ändert (manche PDFs setzen kein hasEOL).
    if (current && lineY != null && y != null && Math.abs(lineY - y) > Math.max(lineHeight, height, 4) * 0.6) {
      pushLine(lineY, lineHeight);
    }
    if (!current) {
      lineY = y;
      lineHeight = height;
    }
    current += item.str;
    if (height > lineHeight) lineHeight = height;
    if (item.hasEOL) {
      pushLine(lineY, lineHeight);
      lineY = null;
      lineHeight = 0;
    } else if (item.str && !item.str.endsWith(" ")) {
      current += " ";
    }
  }
  pushLine(lineY, lineHeight);
  return lines.join("\n").replace(/ +\n/g, "\n").trim();
}

async function extractPdf(data: ArrayBuffer, options: ExtractOptions): Promise<ExtractResult> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(data) });
  const pdf = await loadingTask.promise;
  const total = pdf.numPages;
  const pages: PageText[] = [];
  let ocrPages = 0;

  try {
    for (let number = 1; number <= total; number += 1) {
      throwIfAborted(options.signal);
      options.onProgress?.({ stage: "extracting", current: number, total });
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      let text = textFromPdfItems(content.items as PdfTextItem[]);

      if (text.replace(/\s/g, "").length < MIN_TEXT_CHARS_PER_PAGE && ocrPages < MAX_OCR_PAGES) {
        options.onProgress?.({ stage: "ocr", current: number, total });
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(2.5, MAX_IMAGE_EDGE / Math.max(base.width, base.height));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d");
        if (context) {
          await page.render({ canvas, canvasContext: context, viewport }).promise;
          const scanned = await ocrImage(await canvasToJpeg(canvas), options, number);
          if (scanned.trim().length > text.length) text = scanned.trim();
          ocrPages += 1;
        }
        canvas.width = 0;
        canvas.height = 0;
      }
      page.cleanup();
      if (text) pages.push({ page: number, text });
    }
  } finally {
    await loadingTask.destroy().catch(() => undefined);
  }
  return { pages, pageCount: total, ocrPages };
}

export async function extractFile(file: Blob, kind: DocumentKind, options: ExtractOptions): Promise<ExtractResult> {
  throwIfAborted(options.signal);
  switch (kind) {
    case "pdf":
      return extractPdf(await file.arrayBuffer(), options);
    case "docx": {
      options.onProgress?.({ stage: "extracting", current: 1, total: 1 });
      const { extractDocx } = await import("@/lib/extract/docx");
      const pages = await extractDocx(await file.arrayBuffer());
      return { pages, pageCount: null, ocrPages: 0 };
    }
    case "pptx": {
      options.onProgress?.({ stage: "extracting", current: 1, total: 1 });
      const { extractPptx } = await import("@/lib/extract/pptx");
      const pages = await extractPptx(await file.arrayBuffer());
      return { pages, pageCount: pages.length, ocrPages: 0 };
    }
    case "image": {
      options.onProgress?.({ stage: "ocr", current: 1, total: 1 });
      const text = await ocrImage(await imageToJpeg(file), options, 1);
      return { pages: text.trim() ? [{ page: 1, text }] : [], pageCount: 1, ocrPages: 1 };
    }
    case "text": {
      options.onProgress?.({ stage: "extracting", current: 1, total: 1 });
      const text = await file.text();
      return { pages: text.trim() ? [{ page: null, text }] : [], pageCount: null, ocrPages: 0 };
    }
  }
}
