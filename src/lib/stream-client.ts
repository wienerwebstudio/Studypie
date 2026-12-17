"use client";

import { ApiError } from "@/lib/extract/browser";
import { readNdjson, type StreamEvent } from "@/lib/ndjson";

/**
 * POST an eine NDJSON-Route. Fehler vor Stream-Beginn kommen als JSON mit Statuscode,
 * Fehler während des Streams als {t:"error"}-Ereignis – beides wird zu ApiError.
 */
export async function postStream(
  url: string,
  body: unknown,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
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
  if (!response.ok) {
    const json = (await response.json().catch(() => null)) as { error?: string; code?: string } | null;
    throw new ApiError(json?.error ?? "Da ist etwas schiefgegangen.", response.status, json?.code ?? "error");
  }
  let failure: ApiError | null = null;
  await readNdjson(response, (event) => {
    if (event.t === "ping") return;
    if (event.t === "error") {
      failure = new ApiError(String(event.message ?? "Da ist etwas schiefgegangen."), 500, String(event.code ?? "error"));
      return;
    }
    onEvent(event);
  });
  if (failure) throw failure;
}
