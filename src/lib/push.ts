import "server-only";
import webpush from "web-push";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";

export interface StoredSubscription {
  id?: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

let configured = false;

export function isPushServerConfigured(): boolean {
  return publicEnv.vapidPublicKey.length > 20 && serverEnv.vapidPrivateKey.length > 20;
}

function configure(): void {
  if (configured) return;
  webpush.setVapidDetails(serverEnv.vapidSubject, publicEnv.vapidPublicKey, serverEnv.vapidPrivateKey);
  configured = true;
}

/** Sendet eine Push-Nachricht. "gone" bedeutet: Das Abo existiert nicht mehr und kann gelöscht werden. */
export async function sendPush(subscription: StoredSubscription, payload: PushPayload): Promise<"ok" | "gone" | "error"> {
  if (!isPushServerConfigured()) return "error";
  configure();
  try {
    await webpush.sendNotification(
      { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
      JSON.stringify(payload),
      { TTL: 6 * 60 * 60, urgency: "normal" },
    );
    return "ok";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("[studypie] Push fehlgeschlagen:", status ?? error);
    return "error";
  }
}

/** Erinnerungstext – freundlich, nie vorwurfsvoll. */
export function reminderMessage(input: { name: string | null; due: number; streak: number }): PushPayload {
  const name = input.name?.trim();
  const hello = name ? `${name}, ` : "";
  if (input.due > 0) {
    return {
      title: input.streak > 1 ? `🔥 ${input.streak} Tage – bleib dran!` : "Zeit für eine kleine Lernrunde 💗",
      body: `${hello}${input.due} ${input.due === 1 ? "Karte wartet" : "Karten warten"} auf dich. Zehn Minuten reichen – du schaffst das!`,
      url: "/lernen/alle",
      tag: "studypie-reminder",
    };
  }
  return {
    title: input.streak > 1 ? `🔥 ${input.streak} Tage – bleib dran!` : "Pie denkt an dich 🍒",
    body: `${hello}heute ist nichts fällig. Magst du trotzdem kurz frei üben oder Pie etwas fragen?`,
    url: "/",
    tag: "studypie-reminder",
  };
}
