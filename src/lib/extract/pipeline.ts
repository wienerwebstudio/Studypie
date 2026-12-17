"use client";

import { STORAGE_BUCKET } from "@/lib/documents";
import { publicEnv } from "@/lib/env";
import { ApiError, extractFile, postJson } from "@/lib/extract/browser";
import type { PageText } from "@/lib/extract/chunk";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { StudyDocument } from "@/lib/types";

export type PipelineStage = "creating" | "uploading" | "extracting" | "ocr" | "saving" | "embedding" | "done";

export interface PipelineProgress {
  stage: PipelineStage;
  /** Gesamtfortschritt 0–100 */
  percent: number;
  detail: string;
}

export const STAGE_LABELS: Record<PipelineStage, string> = {
  creating: "Wird vorbereitet",
  uploading: "Wird hochgeladen",
  extracting: "Text wird gelesen",
  ocr: "Pie liest die Seite (Texterkennung)",
  saving: "Wird in Abschnitte zerlegt",
  embedding: "Wird durchsuchbar gemacht",
  done: "Fertig",
};

interface Hooks {
  onProgress: (progress: PipelineProgress) => void;
  onDocument?: (document: StudyDocument) => void;
  signal?: AbortSignal;
}

const MAX_BATCH_CHARS = 700_000;

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export function describeError(error: unknown): string {
  if (isAbort(error)) return "Abgebrochen.";
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) {
    if (/password|encrypted/i.test(error.message)) return "Diese PDF ist passwortgeschützt. Bitte entferne den Schutz und lade sie erneut hoch.";
    if (/invalid pdf|corrupt|central directory|zip/i.test(error.message)) return "Die Datei scheint beschädigt zu sein und konnte nicht gelesen werden.";
    return error.message;
  }
  return "Da ist etwas schiefgegangen.";
}

/** Direkter Upload in Supabase Storage – mit Fortschritt (XHR) und der Session der Nutzerin. */
async function uploadToStorage(file: Blob, path: string, mime: string, onPercent: (percent: number) => void, signal?: AbortSignal): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError("Bitte melde dich neu an.", 401, "unauthorized");

  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const url = `${publicEnv.supabaseUrl}/storage/v1/object/${STORAGE_BUCKET}/${encodedPath}`;

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", publicEnv.supabaseAnonKey);
    xhr.setRequestHeader("x-upsert", "true");
    xhr.setRequestHeader("Content-Type", mime);
    xhr.setRequestHeader("Cache-Control", "max-age=3600");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onPercent(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = "Der Upload hat nicht geklappt.";
      if (xhr.status === 413) message = "Die Datei ist zu groß für den Speicher (max. 50 MB).";
      if (xhr.status === 415 || /mime/i.test(xhr.responseText)) message = "Dieses Dateiformat ist nicht erlaubt.";
      reject(new ApiError(message, xhr.status, "upload_failed"));
    };
    xhr.onerror = () => reject(new ApiError("Keine Verbindung beim Hochladen. Versuch es bitte noch einmal.", 0, "network"));
    xhr.onabort = () => reject(new DOMException("Abgebrochen", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

async function setStatus(documentId: string, patch: Partial<StudyDocument>): Promise<void> {
  await getSupabaseBrowserClient().from("documents").update(patch).eq("id", documentId);
}

/** Text extrahieren → Abschnitte speichern → Embeddings. Wird für neue und für erneut verarbeitete Dateien genutzt. */
export async function processDocument(document: StudyDocument, file: Blob, hooks: Hooks): Promise<void> {
  const { onProgress, signal } = hooks;
  try {
    await setStatus(document.id, { status: "extracting", progress: 20, error: null });

    const extracted = await extractFile(file, document.kind, {
      title: document.title,
      signal,
      onProgress: ({ stage, current, total }) => {
        const ratio = total > 0 ? current / total : 1;
        onProgress({
          stage,
          percent: 20 + Math.round(ratio * 50),
          detail: total > 1 ? `Seite ${current} von ${total}` : "",
        });
      },
    });

    onProgress({ stage: "saving", percent: 72, detail: "" });
    const charCount = extracted.pages.reduce((sum, page) => sum + page.text.length, 0);

    // In Teillieferungen senden (Serverfunktionen haben ein Größenlimit für Anfragen).
    const batches: PageText[][] = [];
    let current: PageText[] = [];
    let size = 0;
    for (const page of extracted.pages) {
      if (current.length > 0 && size + page.text.length > MAX_BATCH_CHARS) {
        batches.push(current);
        current = [];
        size = 0;
      }
      current.push(page);
      size += page.text.length;
    }
    batches.push(current);

    let startIndex = 0;
    let embeddingEnabled = false;
    for (let i = 0; i < batches.length; i += 1) {
      const result = await postJson<{ nextIndex: number; status: string; embeddingEnabled: boolean }>(
        "/api/documents/ingest",
        {
          documentId: document.id,
          pages: batches[i],
          first: i === 0,
          final: i === batches.length - 1,
          startIndex,
          pageCount: extracted.pageCount,
          charCount,
          ocrPages: extracted.ocrPages,
        },
        signal,
      );
      startIndex = result.nextIndex;
      embeddingEnabled = result.embeddingEnabled;
      if (result.status === "failed") {
        throw new ApiError("In dieser Datei wurde kein lesbarer Text gefunden.", 422, "no_text");
      }
    }

    if (embeddingEnabled) {
      const total = Math.max(1, startIndex);
      let remaining = total;
      let guard = 0;
      while (remaining > 0 && guard < 500) {
        guard += 1;
        onProgress({
          stage: "embedding",
          percent: 80 + Math.round(((total - remaining) / total) * 19),
          detail: `${total - remaining} von ${total} Abschnitten`,
        });
        const result = await postJson<{ remaining: number; embedded: number }>("/api/documents/embed", { documentId: document.id }, signal);
        if (result.remaining >= remaining && result.embedded === 0) break;
        remaining = result.remaining;
      }
    }

    onProgress({ stage: "done", percent: 100, detail: "" });
  } catch (error) {
    if (!isAbort(error)) {
      await setStatus(document.id, { status: "failed", error: describeError(error).slice(0, 500) }).catch(() => undefined);
    }
    throw error;
  }
}

/** Neue Datei: Eintrag anlegen → hochladen → verarbeiten. */
export async function uploadAndProcess(file: File, subjectId: string, hooks: Hooks): Promise<StudyDocument> {
  hooks.onProgress({ stage: "creating", percent: 1, detail: "" });
  const { document } = await postJson<{ document: StudyDocument }>(
    "/api/documents",
    { subjectId, fileName: file.name, sizeBytes: file.size },
    hooks.signal,
  );
  hooks.onDocument?.(document);

  try {
    await uploadToStorage(
      file,
      document.storage_path as string,
      document.mime_type,
      (percent) => hooks.onProgress({ stage: "uploading", percent: 1 + Math.round(percent * 0.19), detail: `${percent} %` }),
      hooks.signal,
    );
  } catch (error) {
    if (!isAbort(error)) {
      await setStatus(document.id, { status: "failed", error: describeError(error).slice(0, 500) }).catch(() => undefined);
    }
    throw error;
  }

  await processDocument(document, file, hooks);
  return document;
}

/** Bereits hochgeladene Datei erneut verarbeiten (z. B. nach einem Abbruch). */
export async function reprocessDocument(document: StudyDocument, hooks: Hooks): Promise<void> {
  if (!document.storage_path) throw new ApiError("Zu dieser Unterlage gibt es keine Datei mehr.", 404, "no_file");
  hooks.onProgress({ stage: "creating", percent: 5, detail: "Datei wird geladen" });
  const { data, error } = await getSupabaseBrowserClient().storage.from(STORAGE_BUCKET).download(document.storage_path);
  if (error || !data) {
    throw new ApiError("Die Datei konnte nicht geladen werden. Lade sie bitte noch einmal hoch.", 404, "download_failed");
  }
  await processDocument(document, data, hooks);
}
