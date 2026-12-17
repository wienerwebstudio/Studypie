import { z } from "zod";
import { embedTexts, toVectorLiteral } from "@/lib/ai/embeddings";
import { AppError } from "@/lib/ai/errors";
import { assertWithinBudget, logUsage } from "@/lib/ai/usage";
import { jsonOk, parseBody, uuidSchema, withUser } from "@/lib/api";
import { isEmbeddingConfigured } from "@/lib/env.server";

export const maxDuration = 60;

const BATCH_SIZE = 32;
const bodySchema = z.object({ documentId: uuidSchema });

/** Berechnet Embeddings für die nächsten Abschnitte ohne Vektor. Der Browser ruft das auf, bis remaining = 0 ist. */
export const POST = withUser("embed", async ({ supabase, user, request }) => {
  const { documentId } = await parseBody(request, bodySchema);

  const { data: document } = await supabase.from("documents").select("id, chunk_count").eq("id", documentId).maybeSingle();
  if (!document) throw new AppError("Diese Unterlage gibt es nicht (mehr).", 404, "not_found");

  if (!isEmbeddingConfigured()) {
    await supabase.from("documents").update({ status: "ready", progress: 100 }).eq("id", documentId);
    return jsonOk({ remaining: 0, embedded: 0, enabled: false });
  }
  await assertWithinBudget(supabase, user.id);

  const { data: pending, error } = await supabase
    .from("chunks")
    .select("id, heading, content")
    .eq("document_id", documentId)
    .is("embedding", null)
    .order("chunk_index", { ascending: true })
    .limit(BATCH_SIZE);
  if (error) throw new AppError("Die Abschnitte konnten nicht geladen werden.", 500, "db_error");

  const rows = (pending ?? []) as Array<{ id: string; heading: string | null; content: string }>;
  if (rows.length > 0) {
    const result = await embedTexts(
      rows.map((row) => (row.heading ? `${row.heading}\n\n${row.content}` : row.content)),
      "document",
    );
    if (result) {
      await Promise.all(
        rows.map((row, index) =>
          supabase
            .from("chunks")
            .update({ embedding: toVectorLiteral(result.embeddings[index] as number[]) })
            .eq("id", row.id),
        ),
      );
      await logUsage(supabase, {
        feature: "embedding",
        model: result.model,
        usage: { inputTokens: result.tokens, outputTokens: 0, cacheCreationTokens: 0, cacheReadTokens: 0 },
      });
    }
  }

  const { count } = await supabase
    .from("chunks")
    .select("id", { count: "exact", head: true })
    .eq("document_id", documentId)
    .is("embedding", null);
  const remaining = count ?? 0;
  const total = Math.max(1, Number(document.chunk_count) || rows.length);
  if (remaining === 0) {
    await supabase.from("documents").update({ status: "ready", progress: 100, status_detail: null }).eq("id", documentId);
  } else {
    await supabase
      .from("documents")
      .update({ progress: Math.min(99, 80 + Math.round(((total - remaining) / total) * 19)) })
      .eq("id", documentId);
  }
  return jsonOk({ remaining, embedded: rows.length, enabled: true });
});
