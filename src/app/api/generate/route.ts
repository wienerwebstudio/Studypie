import { z } from "zod";
import { toAppError } from "@/lib/ai/client";
import { AppError } from "@/lib/ai/errors";
import {
  generateFlashcards,
  generateOverview,
  generateQuiz,
  generateSummary,
  renderChunks,
  type SourceChunk,
} from "@/lib/ai/generate";
import { assertWithinBudget } from "@/lib/ai/usage";
import { parseBody, uuidSchema, withUser } from "@/lib/api";
import { formatSource } from "@/lib/extract/chunk";
import { ndjsonResponse } from "@/lib/ndjson";
import { CARD_TYPES, QUESTION_TYPES, type StudyDocument } from "@/lib/types";
import { truncate } from "@/lib/utils";

export const maxDuration = 120;

const bodySchema = z.discriminatedUnion("task", [
  z.object({
    task: z.literal("summary"),
    documentId: uuidSchema,
    chunkFrom: z.number().int().min(0),
    chunkTo: z.number().int().min(0),
    partLabel: z.string().max(80).optional(),
  }),
  z.object({
    task: z.literal("flashcards"),
    documentId: uuidSchema,
    chunkFrom: z.number().int().min(0),
    chunkTo: z.number().int().min(0),
    count: z.number().int().min(1).max(30),
    types: z.array(z.enum(CARD_TYPES)).max(5).default([]),
    partLabel: z.string().max(80).optional(),
  }),
  z.object({
    task: z.literal("quiz"),
    documentId: uuidSchema,
    chunkFrom: z.number().int().min(0),
    chunkTo: z.number().int().min(0),
    count: z.number().int().min(1).max(25),
    types: z.array(z.enum(QUESTION_TYPES)).max(3).default([]),
    partLabel: z.string().max(80).optional(),
  }),
  z.object({
    task: z.literal("overview"),
    documentId: uuidSchema,
    summaryIds: z.array(uuidSchema).min(2).max(60),
  }),
]);

const MAX_SEGMENT_CHARS = 140_000;

/**
 * Erzeugt Lernmaterial für einen Ausschnitt einer Unterlage (ein Claude-Aufruf pro Anfrage).
 * Die Antwort ist ein NDJSON-Stream mit Lebenszeichen, damit die Verbindung offen bleibt.
 */
export const POST = withUser("generate", async ({ supabase, user, request }) => {
  const body = await parseBody(request, bodySchema);
  await assertWithinBudget(supabase, user.id);

  const { data: documentRow } = await supabase.from("documents").select("*").eq("id", body.documentId).maybeSingle();
  if (!documentRow) throw new AppError("Diese Unterlage gibt es nicht (mehr).", 404, "not_found");
  const document = documentRow as StudyDocument;
  if (document.status !== "ready") throw new AppError("Diese Unterlage wird noch verarbeitet.", 409, "not_ready");

  return ndjsonResponse(
    async (send) => {
      if (body.task === "overview") {
        const { data: parts } = await supabase
          .from("summaries")
          .select("id, title, content, page_from")
          .eq("document_id", document.id)
          .in("id", body.summaryIds)
          .order("page_from", { ascending: true, nullsFirst: false });
        const rows = (parts ?? []) as Array<{ id: string; title: string; content: string }>;
        if (rows.length < 2) throw new AppError("Für einen Überblick braucht es mindestens zwei Teil-Zusammenfassungen.", 400, "too_few");
        const text = rows.map((row) => `## ${row.title}\n\n${row.content}`).join("\n\n---\n\n");
        const overview = await generateOverview({ supabase, title: document.title, body: text.slice(0, MAX_SEGMENT_CHARS), signal: request.signal });
        const { data: saved, error } = await supabase
          .from("summaries")
          .insert({
            subject_id: document.subject_id,
            document_id: document.id,
            title: overview.title,
            content: overview.summary_markdown,
            key_terms: overview.key_terms,
            origin: "ai",
          })
          .select("id")
          .single();
        if (error) throw new AppError("Der Überblick konnte nicht gespeichert werden.", 500, "db_error");
        send({ t: "done", task: "overview", created: 1, summaryId: (saved as { id: string }).id });
        return;
      }

      if (body.chunkTo < body.chunkFrom) throw new AppError("Ungültiger Bereich.", 400, "invalid_range");
      const { data: chunkRows, error: chunkError } = await supabase
        .from("chunks")
        .select("chunk_index, page_from, page_to, heading, content")
        .eq("document_id", document.id)
        .gte("chunk_index", body.chunkFrom)
        .lte("chunk_index", body.chunkTo)
        .order("chunk_index", { ascending: true })
        .limit(400);
      if (chunkError) throw new AppError("Die Abschnitte konnten nicht geladen werden.", 500, "db_error");
      const chunks = (chunkRows ?? []) as SourceChunk[];
      if (chunks.length === 0) throw new AppError("In diesem Bereich gibt es keinen Text.", 400, "empty_range");

      const text = renderChunks(chunks, document.kind);
      if (text.length > MAX_SEGMENT_CHARS) {
        throw new AppError("Dieser Bereich ist zu groß für einen Durchgang. Wähle bitte einen kleineren Seitenbereich.", 413, "segment_too_large");
      }
      const pages = chunks.flatMap((c) => [c.page_from, c.page_to]).filter((p): p is number => p != null);
      const pageFrom = pages.length > 0 ? Math.min(...pages) : null;
      const pageTo = pages.length > 0 ? Math.max(...pages) : null;
      const context = { supabase, title: document.title, body: text, signal: request.signal };
      const labelFor = (page: number | null) => {
        const where = page != null ? formatSource(document.kind, page, page) : "";
        return where ? `${document.title}, ${where}` : document.title;
      };

      if (body.task === "summary") {
        const summary = await generateSummary(context, { partLabel: body.partLabel });
        const { data: saved, error } = await supabase
          .from("summaries")
          .insert({
            subject_id: document.subject_id,
            document_id: document.id,
            title: summary.title,
            page_from: pageFrom,
            page_to: pageTo,
            content: summary.summary_markdown,
            key_terms: summary.key_terms,
            origin: "ai",
          })
          .select("id")
          .single();
        if (error) throw new AppError("Die Zusammenfassung konnte nicht gespeichert werden.", 500, "db_error");
        send({ t: "done", task: "summary", created: 1, summaryId: (saved as { id: string }).id });
        return;
      }

      if (body.task === "flashcards") {
        const { data: existing } = await supabase
          .from("flashcards")
          .select("front")
          .eq("document_id", document.id)
          .order("created_at", { ascending: false })
          .limit(80);
        const avoid = ((existing ?? []) as Array<{ front: string }>).map((row) => truncate(row.front.replace(/\s+/g, " "), 120));
        const cards = await generateFlashcards(context, { count: body.count, types: body.types, avoid, partLabel: body.partLabel });
        const { error } = await supabase.from("flashcards").insert(
          cards.map((card) => ({
            subject_id: document.subject_id,
            document_id: document.id,
            card_type: card.card_type,
            front: card.front,
            back: card.back,
            explanation: card.explanation,
            source_page: card.source_page,
            source_label: labelFor(card.source_page),
            origin: "ai",
          })),
        );
        if (error) throw new AppError("Die Karteikarten konnten nicht gespeichert werden.", 500, "db_error");
        send({ t: "done", task: "flashcards", created: cards.length });
        return;
      }

      const { data: existing } = await supabase
        .from("quiz_questions")
        .select("question")
        .eq("document_id", document.id)
        .order("created_at", { ascending: false })
        .limit(60);
      const avoid = ((existing ?? []) as Array<{ question: string }>).map((row) => truncate(row.question.replace(/\s+/g, " "), 140));
      const questions = await generateQuiz(context, { count: body.count, types: body.types, avoid, partLabel: body.partLabel });
      const { error } = await supabase.from("quiz_questions").insert(
        questions.map((question) => ({
          subject_id: document.subject_id,
          document_id: document.id,
          question_type: question.question_type,
          question: question.question,
          options: question.options,
          correct_index: question.correct_index,
          correct_bool: question.correct_bool,
          correct_text: question.correct_text,
          accepted_answers: question.accepted_answers,
          explanation: question.explanation,
          source_page: question.source_page,
          source_label: labelFor(question.source_page),
          difficulty: question.difficulty,
          origin: "ai",
        })),
      );
      if (error) throw new AppError("Die Quizfragen konnten nicht gespeichert werden.", 500, "db_error");
      send({ t: "done", task: "quiz", created: questions.length });
    },
    {
      onError: (error) => {
        const appError = toAppError(error);
        if (appError.status >= 500) console.error("[studypie] Generierung fehlgeschlagen:", error);
        return { message: appError.message, code: appError.code };
      },
    },
  );
});
