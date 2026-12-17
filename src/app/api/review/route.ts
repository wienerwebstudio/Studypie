import { z } from "zod";
import { AppError } from "@/lib/ai/errors";
import { jsonOk, parseBody, uuidSchema, withUser } from "@/lib/api";
import { reviewCard, shouldRequeue, type FsrsFields, type ReviewRating } from "@/lib/fsrs";
import type { Flashcard } from "@/lib/types";

const bodySchema = z.object({
  cardId: uuidSchema,
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  durationMs: z.number().int().min(0).max(3_600_000).optional(),
});

/** Bewertet eine Karte: FSRS berechnet auf dem Server den neuen Zustand, dazu ein Protokolleintrag. */
export const POST = withUser("write", async ({ supabase, request }) => {
  const body = await parseBody(request, bodySchema);
  const { data: row } = await supabase.from("flashcards").select("*").eq("id", body.cardId).maybeSingle();
  if (!row) throw new AppError("Diese Karte gibt es nicht (mehr).", 404, "not_found");
  const card = row as Flashcard;

  const now = new Date();
  const outcome = reviewCard(card as FsrsFields, body.rating as ReviewRating, now);

  const { data: updated, error } = await supabase.from("flashcards").update(outcome.card).eq("id", card.id).select("*").single();
  if (error || !updated) throw new AppError("Die Bewertung konnte nicht gespeichert werden.", 500, "db_error");

  const { error: logError } = await supabase.from("review_logs").insert({
    card_id: card.id,
    subject_id: card.subject_id,
    ...outcome.log,
    duration_ms: body.durationMs ?? null,
  });
  if (logError) console.error("[studypie] Lernprotokoll konnte nicht geschrieben werden:", logError.message);

  return jsonOk({ card: updated as Flashcard, requeue: shouldRequeue(outcome.card, now) });
});
