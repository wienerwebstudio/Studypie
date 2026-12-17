import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { localDateString, localHour } from "@/lib/dates";
import { isServiceRoleConfigured, serverEnv } from "@/lib/env.server";
import { effectiveStreak } from "@/lib/gamification";
import { isPushServerConfigured, reminderMessage, sendPush, type StoredSubscription } from "@/lib/push";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Profile } from "@/lib/types";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

function authorized(request: NextRequest): boolean {
  const secret = serverEnv.cronSecret;
  if (secret.length < 16) return false;
  const header = request.headers.get("authorization") ?? "";
  const given = Buffer.from(header.replace(/^Bearer\s+/i, ""));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Stündlicher Job (Netlify Scheduled Function → netlify/functions/reminders.mts):
 * schickt allen, die Erinnerungen aktiviert haben, zur gewählten Stunde eine Push-Nachricht –
 * höchstens einmal pro Tag und nur, wenn heute noch nicht gelernt wurde.
 */
async function handle(request: NextRequest): Promise<NextResponse> {
  if (!authorized(request)) return NextResponse.json({ error: "Nicht erlaubt." }, { status: 401 });
  if (!isPushServerConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json({ skipped: "Push oder Service-Role-Key nicht konfiguriert." });
  }

  const admin = createSupabaseAdminClient();
  const { data: profiles, error } = await admin
    .from("profiles")
    .select("id, display_name, timezone, reminder_hour, last_reminder_date, last_study_date, streak_current")
    .eq("reminders_enabled", true)
    .limit(1000);
  if (error) return NextResponse.json({ error: "Profile konnten nicht geladen werden." }, { status: 500 });

  const now = new Date();
  let sent = 0;
  let checked = 0;
  for (const profile of (profiles ?? []) as Array<Pick<Profile, "id" | "display_name" | "timezone" | "reminder_hour" | "last_reminder_date" | "last_study_date" | "streak_current">>) {
    checked += 1;
    const today = localDateString(profile.timezone, now);
    if (localHour(profile.timezone, now) !== profile.reminder_hour) continue;
    if (profile.last_reminder_date === today || profile.last_study_date === today) continue;

    const [{ count: due }, { data: subscriptions }] = await Promise.all([
      admin
        .from("flashcards")
        .select("id", { count: "exact", head: true })
        .eq("user_id", profile.id)
        .eq("suspended", false)
        .lte("due", now.toISOString()),
      admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", profile.id),
    ]);
    const payload = reminderMessage({
      name: profile.display_name,
      due: due ?? 0,
      streak: effectiveStreak(profile.streak_current, profile.last_study_date, today),
    });

    let delivered = false;
    for (const subscription of (subscriptions ?? []) as Required<StoredSubscription>[]) {
      const result = await sendPush(subscription, payload);
      if (result === "ok") {
        delivered = true;
        await admin.from("push_subscriptions").update({ last_success_at: now.toISOString() }).eq("id", subscription.id);
      } else if (result === "gone") {
        await admin.from("push_subscriptions").delete().eq("id", subscription.id);
      }
    }
    if (delivered) {
      sent += 1;
      await admin.from("profiles").update({ last_reminder_date: today }).eq("id", profile.id);
    }
  }
  return NextResponse.json({ checked, sent });
}

export const GET = handle;
export const POST = handle;
