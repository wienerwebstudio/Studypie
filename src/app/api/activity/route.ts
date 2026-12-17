import { z } from "zod";
import { recordActivity } from "@/lib/activity";
import { jsonOk, parseBody, uuidSchema, withUser } from "@/lib/api";
import { XP } from "@/lib/gamification";

const bodySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("flashcards"),
    subjectId: uuidSchema.nullable(),
    reviewed: z.number().int().min(1).max(500),
    again: z.number().int().min(0).max(500),
    durationSeconds: z.number().int().min(0).max(6 * 3600),
  }),
  z.object({
    kind: z.literal("pomodoro"),
    subjectId: uuidSchema.nullable(),
    durationSeconds: z.number().int().min(60).max(4 * 3600),
  }),
]);

/** Verbucht eine abgeschlossene Lerneinheit (Kartenrunde oder Pomodoro) – XP werden hier berechnet. */
export const POST = withUser("write", async ({ supabase, user, request }) => {
  const body = await parseBody(request, bodySchema);

  if (body.kind === "flashcards") {
    const again = Math.min(body.again, body.reviewed);
    const result = await recordActivity(supabase, user.id, {
      kind: "flashcards",
      subjectId: body.subjectId,
      items: body.reviewed,
      correct: body.reviewed - again,
      durationSeconds: body.durationSeconds,
      xp: (body.reviewed - again) * XP.cardReview + again * XP.cardAgain,
    });
    return jsonOk(result);
  }

  // Pomodoro: volle XP ab 20 Minuten konzentrierter Zeit, darunter anteilig.
  const minutes = body.durationSeconds / 60;
  const xp = minutes >= 20 ? XP.pomodoroFinished : Math.round((minutes / 20) * XP.pomodoroFinished);
  const result = await recordActivity(supabase, user.id, {
    kind: "pomodoro",
    subjectId: body.subjectId,
    items: 1,
    correct: 0,
    durationSeconds: body.durationSeconds,
    xp,
  });
  return jsonOk(result);
});
