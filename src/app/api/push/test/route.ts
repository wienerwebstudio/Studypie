import { AppError } from "@/lib/ai/errors";
import { jsonOk, withUser } from "@/lib/api";
import { isPushServerConfigured, sendPush, type StoredSubscription } from "@/lib/push";

/** Schickt eine Test-Benachrichtigung an alle Geräte der Nutzerin. */
export const POST = withUser("account", async ({ supabase }) => {
  if (!isPushServerConfigured()) throw new AppError("Push ist auf dem Server noch nicht eingerichtet.", 503, "push_not_configured");
  const { data } = await supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth");
  const subscriptions = (data ?? []) as Required<StoredSubscription>[];
  if (subscriptions.length === 0) throw new AppError("Auf diesem Konto ist noch kein Gerät für Erinnerungen angemeldet.", 404, "no_subscription");

  let sent = 0;
  for (const subscription of subscriptions) {
    const result = await sendPush(subscription, {
      title: "Hallo von Pie! 🍒",
      body: "So sehen deine Lern-Erinnerungen aus. Du schaffst das 💗",
      url: "/",
      tag: "studypie-test",
    });
    if (result === "ok") sent += 1;
    if (result === "gone") await supabase.from("push_subscriptions").delete().eq("id", subscription.id);
  }
  if (sent === 0) throw new AppError("Die Test-Nachricht konnte nicht zugestellt werden. Aktiviere die Erinnerungen bitte neu.", 502, "push_failed");
  return jsonOk({ sent });
});
