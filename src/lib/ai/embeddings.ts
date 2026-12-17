import "server-only";
import { AppError } from "@/lib/ai/errors";
import { isEmbeddingConfigured, serverEnv } from "@/lib/env.server";

export const EMBEDDING_DIMENSIONS = 1024;

export interface EmbeddingResult {
  embeddings: number[][];
  tokens: number;
  model: string;
}

/**
 * Embeddings über Voyage AI (von Anthropic empfohlen; Claude selbst bietet keine an).
 * Ohne VOYAGE_API_KEY gibt die Funktion null zurück – dann nutzt die Suche nur die
 * deutsche Volltextsuche von Postgres.
 */
export async function embedTexts(texts: string[], inputType: "document" | "query"): Promise<EmbeddingResult | null> {
  if (!isEmbeddingConfigured() || texts.length === 0) return null;
  const model = serverEnv.voyageModel;
  const response = await fetch("https://api.voyageai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${serverEnv.voyageApiKey}`,
    },
    body: JSON.stringify({
      input: texts.map((text) => text.slice(0, 16_000)),
      model,
      input_type: inputType,
      output_dimension: EMBEDDING_DIMENSIONS,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("[studypie] Voyage-Fehler:", response.status, detail.slice(0, 300));
    if (response.status === 429) {
      throw new AppError("Die Embedding-API ist gerade ausgelastet. Bitte gleich noch einmal versuchen.", 429, "embedding_rate_limited");
    }
    throw new AppError("Die Embeddings konnten nicht berechnet werden.", 502, "embedding_failed");
  }
  const json = (await response.json()) as {
    data: Array<{ embedding: number[]; index: number }>;
    usage?: { total_tokens?: number };
  };
  const embeddings = [...json.data].sort((a, b) => a.index - b.index).map((item) => item.embedding);
  if (embeddings.length !== texts.length || embeddings.some((e) => e.length !== EMBEDDING_DIMENSIONS)) {
    throw new AppError("Die Embedding-API hat ein unerwartetes Format geliefert.", 502, "embedding_invalid");
  }
  return { embeddings, tokens: json.usage?.total_tokens ?? 0, model };
}

/** pgvector erwartet das Literal "[0.1,0.2,…]". */
export function toVectorLiteral(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}
