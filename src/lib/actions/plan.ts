"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordActivity } from "@/lib/activity";
import { localDateString } from "@/lib/dates";
import { XP } from "@/lib/gamification";
import { generatePlan } from "@/lib/plan-service";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionResult, Profile, StudyPlanItem, Subject } from "@/lib/types";
import { isUuid } from "@/lib/utils";

async function authed() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  await enforceRateLimit(supabase, "write");
  return { supabase, user: data.user };
}

function refresh(subjectId: string) {
  revalidatePath("/");
  revalidatePath("/plan");
  revalidatePath(`/faecher/${subjectId}/plan`);
}

export async function generatePlanAction(subjectId: string): Promise<ActionResult<{ items: number; overloaded: boolean; averageMinutes: number }>> {
  if (!isUuid(subjectId)) return { ok: false, error: "Ungültige ID." };
  const { supabase, user } = await authed();
  const [{ data: subject }, { data: profile }] = await Promise.all([
    supabase.from("subjects").select("*").eq("id", subjectId).maybeSingle(),
    supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle(),
  ]);
  if (!subject) return { ok: false, error: "Dieses Fach gibt es nicht (mehr)." };
  const row = subject as Subject;
  if (!row.exam_date) return { ok: false, error: "Trag zuerst einen Prüfungstermin ein – dann plant Pie für dich." };
  const today = localDateString((profile as Pick<Profile, "timezone"> | null)?.timezone);

  try {
    const plan = await generatePlan(supabase, row, today);
    refresh(subjectId);
    if (plan.items.length === 0) {
      return { ok: false, error: "Es gibt noch nichts zu planen. Lade zuerst Unterlagen hoch oder leg Karten an." };
    }
    return {
      ok: true,
      data: { items: plan.items.length, overloaded: plan.overloaded, averageMinutes: plan.averageMinutes },
      message: plan.overloaded
        ? `Plan erstellt – es wird sportlich: etwa ${plan.averageMinutes} Min. pro Tag. Du schaffst das 💗`
        : `Plan erstellt: etwa ${plan.averageMinutes} Min. pro Tag 💗`,
    };
  } catch {
    return { ok: false, error: "Der Plan konnte nicht erstellt werden. Versuch es bitte noch einmal." };
  }
}

export async function setPlanItemDoneAction(itemId: string, done: boolean): Promise<ActionResult<{ xpEarned: number }>> {
  if (!isUuid(itemId)) return { ok: false, error: "Ungültige ID." };
  const { supabase, user } = await authed();
  const { data: existing } = await supabase.from("study_plan_items").select("*").eq("id", itemId).maybeSingle();
  if (!existing) return { ok: false, error: "Diese Einheit gibt es nicht (mehr)." };
  const item = existing as StudyPlanItem;
  if ((item.status === "done") === done) return { ok: true, data: { xpEarned: 0 } };

  const { error } = await supabase
    .from("study_plan_items")
    .update({ status: done ? "done" : "planned", done_at: done ? new Date().toISOString() : null })
    .eq("id", itemId);
  if (error) return { ok: false, error: "Das konnte nicht gespeichert werden." };

  let xpEarned = 0;
  // XP nur beim ersten Abhaken (done_at war noch nie gesetzt).
  if (done && !item.done_at) {
    try {
      const result = await recordActivity(supabase, user.id, {
        kind: "reading",
        subjectId: item.subject_id,
        items: 1,
        correct: 0,
        durationSeconds: 0,
        xp: XP.planItemDone,
      });
      xpEarned = result.xpEarned;
    } catch {
      // XP sind nett, aber das Abhaken darf daran nicht scheitern.
    }
  }
  refresh(item.subject_id);
  return { ok: true, data: { xpEarned } };
}

export async function clearPlanAction(subjectId: string): Promise<ActionResult> {
  if (!isUuid(subjectId)) return { ok: false, error: "Ungültige ID." };
  const { supabase } = await authed();
  const { error } = await supabase.from("study_plan_items").delete().eq("subject_id", subjectId).neq("status", "done");
  if (error) return { ok: false, error: "Der Plan konnte nicht gelöscht werden." };
  refresh(subjectId);
  return { ok: true, data: undefined, message: "Offene Einheiten entfernt" };
}
