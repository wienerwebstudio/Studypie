import { z } from "zod";
import { AppError } from "@/lib/ai/errors";
import { jsonOk, parseBody, uuidSchema, withUser } from "@/lib/api";
import { isEmbeddingConfigured } from "@/lib/env.server";
import { chunkPages } from "@/lib/extract/chunk";

export const maxDuration = 60;

const bodySchema = z.object({
  documentId: uuidSchema,
  pages: z
    .array(
      z.object({
        page: z.number().int().min(1).max(100000).nullable(),
        text: z.string().max(400_000),
      }),
    )
    .max(2000),
  /** Erste Teillieferung: vorhandene Abschnitte werden ersetzt. */
  first: z.boolean().default(true),
  /** Letzte Teillieferung: Status wird fortgeschrieben. */
  final: z.boolean().default(true),
  startIndex: z.number().int().min(0).default(0),
  pageCount: z.number().int().min(0).max(100000).nullable().optional(),
  charCount: z.number().int().min(0).optional(),
  ocrPages: z.number().int().min(0).optional(),
});

/** Nimmt den im Browser extrahierten Text entgegen, zerlegt ihn in Abschnitte und speichert sie. */
export const POST = withUser("ingest", async ({ supabase, request }) => {
  const body = await parseBody(request, bodySchema);

  const { data: document } = await supabase
    .from("documents")
    .select("id, subject_id")
    .eq("id", body.documentId)
    .maybeSingle();
  if (!document) throw new AppError("Diese Unterlage gibt es nicht (mehr).", 404, "not_found");

  if (body.first) {
    const { error: deleteError } = await supabase.from("chunks").delete().eq("document_id", body.documentId);
    if (deleteError) throw new AppError("Alte Abschnitte konnten nicht entfernt werden.", 500, "db_error");
    await supabase.from("documents").update({ status: "chunking", error: null }).eq("id", body.documentId);
  }

  const chunks = chunkPages(body.pages, { startIndex: body.startIndex });
  for (let i = 0; i < chunks.length; i += 100) {
    const batch = chunks.slice(i, i + 100).map((chunk) => ({
      ...chunk,
      subject_id: document.subject_id,
      document_id: body.documentId,
    }));
    const { error } = await supabase.from("chunks").insert(batch);
    if (error) throw new AppError("Die Abschnitte konnten nicht gespeichert werden.", 500, "db_error");
  }
  const nextIndex = body.startIndex + chunks.length;

  let status: string = "chunking";
  if (body.final) {
    const embeddingEnabled = isEmbeddingConfigured();
    if (nextIndex === 0) {
      status = "failed";
      await supabase
        .from("documents")
        .update({
          status,
          progress: 0,
          chunk_count: 0,
          error: "In dieser Datei wurde kein lesbarer Text gefunden.",
        })
        .eq("id", body.documentId);
    } else {
      status = embeddingEnabled ? "embedding" : "ready";
      await supabase
        .from("documents")
        .update({
          status,
          progress: embeddingEnabled ? 80 : 100,
          status_detail: null,
          error: null,
          chunk_count: nextIndex,
          page_count: body.pageCount ?? null,
          char_count: body.charCount ?? null,
          ocr_pages: body.ocrPages ?? 0,
        })
        .eq("id", body.documentId);
    }
  }

  return jsonOk({ nextIndex, status, embeddingEnabled: isEmbeddingConfigured() });
});
