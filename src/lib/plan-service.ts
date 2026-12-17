import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildUnits, createPlan, redistribute, type ExistingItem, type PlanResult } from "@/lib/plan";
import type { StudyPlanItem, Subject } from "@/lib/types";

/** Erstellt den Lernplan eines Fachs neu. Bereits Erledigtes bleibt als Verlauf erhalten. */
export async function generatePlan(supabase: SupabaseClient, subject: Subject, today: string): Promise<PlanResult> {
  if (!subject.exam_date) throw new Error("Für dieses Fach ist kein Prüfungstermin eingetragen.");

  const [docsResult, cardsResult, questionsResult] = await Promise.all([
    supabase.from("documents").select("id, title, chunk_count").eq("subject_id", subject.id).eq("status", "ready").order("created_at", { ascending: true }),
    supabase.from("flashcards").select("document_id").eq("subject_id", subject.id).eq("suspended", false).limit(5000),
    supabase.from("quiz_questions").select("document_id").eq("subject_id", subject.id).limit(5000),
  ]);
  const count = (rows: Array<{ document_id: string | null }>) => {
    const map = new Map<string | null, number>();
    for (const row of rows) map.set(row.document_id, (map.get(row.document_id) ?? 0) + 1);
    return map;
  };
  const cards = count((cardsResult.data ?? []) as Array<{ document_id: string | null }>);
  const questions = count((questionsResult.data ?? []) as Array<{ document_id: string | null }>);
  const documents = ((docsResult.data ?? []) as Array<{ id: string; title: string; chunk_count: number }>).map((doc) => ({
    id: doc.id,
    title: doc.title,
    chunkCount: doc.chunk_count,
    cards: cards.get(doc.id) ?? 0,
    questions: questions.get(doc.id) ?? 0,
  }));
  const known = new Set(documents.map((doc) => doc.id));
  let loose = 0;
  for (const [documentId, amount] of cards) if (documentId === null || !known.has(documentId)) loose += amount;

  const plan = createPlan(buildUnits(documents, loose), {
    today,
    examDate: subject.exam_date,
    dailyMinutes: subject.daily_minutes,
  });

  await supabase.from("study_plan_items").delete().eq("subject_id", subject.id).neq("status", "done");
  if (plan.items.length > 0) {
    const { error } = await supabase.from("study_plan_items").insert(
      plan.items.map((item) => ({
        subject_id: subject.id,
        document_id: item.documentId,
        plan_date: item.date,
        kind: item.kind,
        title: item.title.slice(0, 200),
        minutes: item.minutes,
        position: item.position,
      })),
    );
    if (error) throw new Error(`Lernplan konnte nicht gespeichert werden: ${error.message}`);
  }
  return plan;
}

/**
 * Verteilt verpasste Einheiten aller Fächer neu (läuft beim Öffnen von Dashboard und Lernplan).
 * Gibt zurück, wie viele Einheiten verschoben wurden.
 */
export async function rebalancePlans(supabase: SupabaseClient, today: string): Promise<number> {
  const { data: missed } = await supabase
    .from("study_plan_items")
    .select("subject_id")
    .eq("status", "planned")
    .lt("plan_date", today)
    .limit(1000);
  const subjectIds = [...new Set(((missed ?? []) as Array<{ subject_id: string }>).map((row) => row.subject_id))];
  if (subjectIds.length === 0) return 0;

  const [{ data: subjects }, { data: items }] = await Promise.all([
    supabase.from("subjects").select("id, exam_date").in("id", subjectIds),
    supabase.from("study_plan_items").select("id, subject_id, kind, minutes, plan_date, position, status").in("subject_id", subjectIds).limit(5000),
  ]);
  const examBySubject = new Map(((subjects ?? []) as Array<Pick<Subject, "id" | "exam_date">>).map((s) => [s.id, s.exam_date]));
  const bySubject = new Map<string, ExistingItem[]>();
  for (const item of (items ?? []) as Array<ExistingItem & { subject_id: string }>) {
    bySubject.set(item.subject_id, [...(bySubject.get(item.subject_id) ?? []), item]);
  }

  let moved = 0;
  for (const subjectId of subjectIds) {
    const examDate = examBySubject.get(subjectId);
    // Ohne (künftigen) Prüfungstermin: Verpasstes einfach auf heute holen.
    const target = examDate && examDate > today ? examDate : today;
    const moves = redistribute(bySubject.get(subjectId) ?? [], { today, examDate: target });
    for (let i = 0; i < moves.length; i += 10) {
      await Promise.all(
        moves.slice(i, i + 10).map((move) =>
          supabase
            .from("study_plan_items")
            .update({
              plan_date: move.plan_date,
              position: move.position,
              ...(move.moved_from ? { original_date: move.moved_from } : {}),
            })
            .eq("id", move.id),
        ),
      );
    }
    moved += moves.filter((move) => move.moved_from !== null).length;
  }
  return moved;
}

export async function loadPlanItems(
  supabase: SupabaseClient,
  options: { subjectId?: string; from?: string; to?: string; includeDone?: boolean },
): Promise<StudyPlanItem[]> {
  let query = supabase.from("study_plan_items").select("*").order("plan_date", { ascending: true }).order("position", { ascending: true }).limit(2000);
  if (options.subjectId) query = query.eq("subject_id", options.subjectId);
  if (options.from) query = query.gte("plan_date", options.from);
  if (options.to) query = query.lte("plan_date", options.to);
  if (options.includeDone === false) query = query.neq("status", "done");
  const { data } = await query;
  return (data ?? []) as StudyPlanItem[];
}
