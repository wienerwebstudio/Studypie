"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

async function authed() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  await enforceRateLimit(supabase, "write");
  return { supabase, user: data.user };
}

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("de-AT", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const settingsSchema = z
  .object({
    display_name: z
      .string()
      .trim()
      .max(60, { error: "Bitte höchstens 60 Zeichen." })
      .transform((value) => (value.length === 0 ? null : value)),
    theme: z.enum(["system", "light", "dark"]),
    celebrations: z.boolean(),
    daily_goal_cards: z.number().int().min(1, { error: "Mindestens 1 Karte." }).max(500, { error: "Höchstens 500 Karten." }),
    pomodoro_work_minutes: z.number().int().min(5, { error: "Mindestens 5 Minuten." }).max(120, { error: "Höchstens 120 Minuten." }),
    pomodoro_break_minutes: z.number().int().min(1, { error: "Mindestens 1 Minute." }).max(60, { error: "Höchstens 60 Minuten." }),
    timezone: z.string().refine(isValidTimeZone, { error: "Unbekannte Zeitzone." }),
    reminder_hour: z.number().int().min(0).max(23),
    monthly_token_limit: z.number().int().min(0, { error: "Das Limit darf nicht negativ sein." }).max(2_000_000_000),
  })
  .partial();

export type SettingsInput = z.input<typeof settingsSchema>;

/** Speichert einzelne Einstellungen im Profil (nur die übergebenen Felder). */
export async function updateSettingsAction(input: SettingsInput): Promise<ActionResult> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Ungültige Eingabe." };
  if (Object.keys(parsed.data).length === 0) return { ok: true, data: undefined };
  const { supabase, user } = await authed();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error) return { ok: false, error: "Die Einstellung konnte nicht gespeichert werden." };
  revalidatePath("/", "layout");
  return { ok: true, data: undefined, message: "Gespeichert" };
}
