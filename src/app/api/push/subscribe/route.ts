import { z } from "zod";
import { AppError } from "@/lib/ai/errors";
import { jsonOk, parseBody, withUser } from "@/lib/api";
import { isPushServerConfigured } from "@/lib/push";

const subscribeSchema = z.object({
  endpoint: z.url().startsWith("https://", { error: "Ungültige Push-Adresse." }).max(2000),
  keys: z.object({ p256dh: z.string().min(10).max(300), auth: z.string().min(10).max(300) }),
  reminderHour: z.number().int().min(0).max(23).optional(),
});

/** Speichert das Push-Abo dieses Browsers und schaltet Erinnerungen ein. */
export const POST = withUser("write", async ({ supabase, user, request }) => {
  if (!isPushServerConfigured()) {
    throw new AppError("Push ist auf dem Server noch nicht eingerichtet (VAPID-Schlüssel fehlen).", 503, "push_not_configured");
  }
  const body = await parseBody(request, subscribeSchema);
  // Ein Abo, das schon für dieses Konto existiert, wird aktualisiert.
  await supabase.from("push_subscriptions").delete().eq("endpoint", body.endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    endpoint: body.endpoint,
    p256dh: body.keys.p256dh,
    auth: body.keys.auth,
    user_agent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
  });
  if (error) throw new AppError("Die Erinnerung konnte nicht eingerichtet werden. Ist dieser Browser schon mit einem anderen Konto verbunden?", 409, "push_conflict");

  await supabase
    .from("profiles")
    .update({ reminders_enabled: true, ...(body.reminderHour !== undefined ? { reminder_hour: body.reminderHour } : {}) })
    .eq("id", user.id);
  return jsonOk({ ok: true });
});

const unsubscribeSchema = z.object({ endpoint: z.string().max(2000).optional() });

/** Entfernt das Abo dieses Browsers (oder alle) und schaltet Erinnerungen aus, wenn keines mehr übrig ist. */
export const DELETE = withUser("write", async ({ supabase, user, request }) => {
  const body = await parseBody(request, unsubscribeSchema);
  if (body.endpoint) await supabase.from("push_subscriptions").delete().eq("endpoint", body.endpoint);
  else await supabase.from("push_subscriptions").delete().eq("user_id", user.id);
  const { count } = await supabase.from("push_subscriptions").select("id", { count: "exact", head: true });
  if ((count ?? 0) === 0) await supabase.from("profiles").update({ reminders_enabled: false }).eq("id", user.id);
  return jsonOk({ ok: true, remaining: count ?? 0 });
});
