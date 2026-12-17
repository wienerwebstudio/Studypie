/**
 * Antworten als NDJSON-Stream (eine JSON-Zeile pro Ereignis).
 * Wird für Chat (Token-Streaming) und Generierung (Lebenszeichen während Claude arbeitet) genutzt.
 */

export type StreamEvent = { t: string } & Record<string, unknown>;

const HEADERS = {
  "Content-Type": "application/x-ndjson; charset=utf-8",
  "Cache-Control": "no-store, no-transform",
  "X-Accel-Buffering": "no",
} as const;

export function ndjsonResponse(
  run: (send: (event: StreamEvent) => void) => Promise<void>,
  options: { onError: (error: unknown) => { message: string; code: string }; heartbeatMs?: number },
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: StreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          closed = true;
        }
      };
      const heartbeat = setInterval(() => send({ t: "ping" }), options.heartbeatMs ?? 4000);
      try {
        await run(send);
      } catch (error) {
        const { message, code } = options.onError(error);
        send({ t: "error", message, code });
      } finally {
        clearInterval(heartbeat);
        closed = true;
        try {
          controller.close();
        } catch {
          // bereits geschlossen (Client hat abgebrochen)
        }
      }
    },
  });
  return new Response(stream, { headers: HEADERS });
}

/** Liest einen NDJSON-Stream im Browser. */
export async function readNdjson(response: Response, onEvent: (event: StreamEvent) => void): Promise<void> {
  if (!response.body) throw new Error("Leere Antwort.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const handle = (line: string) => {
    const text = line.trim();
    if (!text) return;
    try {
      onEvent(JSON.parse(text) as StreamEvent);
    } catch {
      // unvollständige/kaputte Zeile ignorieren
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline !== -1) {
      handle(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf("\n");
    }
  }
  handle(buffer + decoder.decode());
}
