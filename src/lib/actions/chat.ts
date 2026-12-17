"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { XP } from "@/lib/gamification";
import { localDateString } from "@/lib/dates";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CARD_TYPES, type ActionResult, type DraftCard } from "@/lib/types";
import { isUuid } from "@/lib/utils";

async function authed() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  await enforceRateLimit(supabase, "write");
  return { supabase, user: data.user };
}

/** Übernimmt ausgewählte Karten-Entwürfe aus einer Chat-Antwort ins Lernset. */
export async function saveChatCardsAction(
  subjectId: string,
  messageId: string,
  indexes: number[],
): Promise<ActionResult<{ saved: number; cards: DraftCard[] }>> {
  if (!isUuid(subjectId) || !isUuid(messageId) || indexes.length === 0 || indexes.length > 30) {
    return { ok: false, error: "Ungültige Auswahl." };
  }
  const { supabase, user } = await authed();
  const { data: message } = await supabase.from("chat_messages").select("id, cards, thread_id").eq("id", messageId).maybeSingle();
  const row = message as { id: string; cards: DraftCard[] | null; thread_id: string } | null;
  if (!row || !Array.isArray(row.cards)) return { ok: false, error: "Diese Karten gibt es nicht mehr." };

  const { data: thread } = await supabase.from("chat_threads").select("subject_id").eq("id", row.thread_id).maybeSingle();
  if (!thread || (thread as { subject_id: string }).subject_id !== subjectId) return { ok: false, error: "Diese Karten gehören zu einem anderen Fach." };

  const wanted = [...new Set(indexes)].filter((index) => Number.isInteger(index) && index >= 0 && index < row.cards!.length);
  const fresh = wanted.filter((index) => !row.cards![index]!.saved);
  if (fresh.length === 0) return { ok: true, data: { saved: 0, cards: row.cards }, message: "Diese Karten sind schon in deinem Lernset." };

  // Dokument-Verweise nur übernehmen, wenn es die Unterlage noch gibt.
  const documentIds = [...new Set(fresh.map((index) => row.cards![index]!.document_id).filter((id): id is string => Boolean(id) && isUuid(id as string)))];
  const existing = new Set<string>();
  if (documentIds.length > 0) {
    const { data: docs } = await supabase.from("documents").select("id").in("id", documentIds);
    for (const doc of (docs ?? []) as Array<{ id: string }>) existing.add(doc.id);
  }

  const { error } = await supabase.from("flashcards").insert(
    fresh.map((index) => {
      const card = row.cards![index]!;
      return {
        subject_id: subjectId,
        document_id: card.document_id && existing.has(card.document_id) ? card.document_id : null,
        card_type: CARD_TYPES.includes(card.card_type) ? card.card_type : "basic",
        front: card.front.slice(0, 4000),
        back: card.back.slice(0, 6000),
        explanation: card.explanation ?? null,
        source_page: card.source_page ?? null,
        source_label: card.source_label ?? "Aus dem Chat mit Pie",
        origin: "chat",
      };
    }),
  );
  if (error) return { ok: false, error: "Die Karten konnten nicht gespeichert werden." };

  const updated = row.cards.map((card, index) => (fresh.includes(index) ? { ...card, saved: true } : card));
  await supabase.from("chat_messages").update({ cards: updated }).eq("id", messageId);

  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle();
  await supabase.rpc("record_study_activity", {
    p_kind: "chat",
    p_subject_id: subjectId,
    p_items: fresh.length,
    p_correct: 0,
    p_duration_seconds: 0,
    p_xp: XP.chatCardsSaved,
    p_local_date: localDateString((profile as { timezone: string } | null)?.timezone),
  });

  revalidatePath(`/faecher/${subjectId}`, "layout");
  revalidatePath("/");
  return {
    ok: true,
    data: { saved: fresh.length, cards: updated },
    message: fresh.length === 1 ? "1 Karte ins Lernset übernommen 💗" : `${fresh.length} Karten ins Lernset übernommen 💗`,
  };
}

export async function deleteThreadAction(subjectId: string, threadId: string): Promise<ActionResult> {
  if (!isUuid(subjectId) || !isUuid(threadId)) return { ok: false, error: "Ungültige ID." };
  const { supabase } = await authed();
  const { error } = await supabase.from("chat_threads").delete().eq("id", threadId).eq("subject_id", subjectId);
  if (error) return { ok: false, error: "Der Chat konnte nicht gelöscht werden." };
  revalidatePath(`/faecher/${subjectId}/chat`);
  revalidatePath("/chat");
  return { ok: true, data: undefined, message: "Chat gelöscht" };
}
