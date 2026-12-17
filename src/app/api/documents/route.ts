import { z } from "zod";
import { AppError } from "@/lib/ai/errors";
import { jsonOk, parseBody, uuidSchema, withUser } from "@/lib/api";
import { detectKind, MAX_FILE_BYTES, safeFileName, titleFromFileName } from "@/lib/documents";
import { formatBytes } from "@/lib/utils";

const bodySchema = z.object({
  subjectId: uuidSchema,
  fileName: z.string().trim().min(1).max(300),
  sizeBytes: z.number().int().min(1, { error: "Die Datei ist leer." }),
  title: z.string().trim().max(200).optional(),
});

/** Legt den Datenbank-Eintrag an und gibt den Storage-Pfad zurück. Der Upload selbst geht direkt an Supabase Storage. */
export const POST = withUser("ingest", async ({ supabase, user, request }) => {
  const body = await parseBody(request, bodySchema);
  const detected = detectKind(body.fileName);
  if (!detected) {
    throw new AppError("Dieses Dateiformat kann Pie leider nicht lesen. Erlaubt sind PDF, Word (.docx), PowerPoint (.pptx), Bilder und Text.", 415, "unsupported_type");
  }
  if (body.sizeBytes > MAX_FILE_BYTES) {
    throw new AppError(`Die Datei ist zu groß (${formatBytes(body.sizeBytes)}). Maximal sind ${formatBytes(MAX_FILE_BYTES)} möglich.`, 413, "too_large");
  }

  const { data: subject } = await supabase.from("subjects").select("id").eq("id", body.subjectId).maybeSingle();
  if (!subject) throw new AppError("Dieses Fach gibt es nicht (mehr).", 404, "not_found");

  const id = crypto.randomUUID();
  const storagePath = `${user.id}/${id}/${safeFileName(body.fileName)}`;
  const { data, error } = await supabase
    .from("documents")
    .insert({
      id,
      subject_id: body.subjectId,
      title: body.title?.trim() || titleFromFileName(body.fileName),
      file_name: body.fileName,
      mime_type: detected.mime,
      kind: detected.kind,
      storage_path: storagePath,
      size_bytes: body.sizeBytes,
      status: "uploaded",
      progress: 0,
    })
    .select("*")
    .single();
  if (error) throw new AppError("Die Unterlage konnte nicht angelegt werden.", 500, "db_error");
  return jsonOk({ document: data }, 201);
});
