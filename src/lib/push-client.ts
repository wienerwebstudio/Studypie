"use client";

import { publicEnv } from "@/lib/env";
import { ApiError } from "@/lib/extract/browser";

export type PushSupport = "ok" | "unsupported" | "not-configured" | "denied" | "ios-install";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  if (publicEnv.vapidPublicKey.length < 20) return "not-configured";
  const hasApis = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!hasApis) {
    // Am iPhone gibt es Web-Push nur für Apps auf dem Home-Bildschirm.
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    return ios ? "ios-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  return "ok";
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  const reg = existing ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }));
  await navigator.serviceWorker.ready;
  return reg;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "ok") return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Fragt die Erlaubnis ab, abonniert Push und meldet das Abo beim Server an. */
export async function enablePush(reminderHour: number): Promise<void> {
  const support = pushSupport();
  if (support === "not-configured") throw new ApiError("Push ist auf dem Server noch nicht eingerichtet (VAPID-Schlüssel fehlen).", 503, "push_not_configured");
  if (support === "ios-install") throw new ApiError("Am iPhone: Füge StudyPie zuerst über „Teilen → Zum Home-Bildschirm“ hinzu und aktiviere die Erinnerungen dann in der App.", 400, "ios_install");
  if (support === "unsupported") throw new ApiError("Dieser Browser unterstützt leider keine Push-Benachrichtigungen.", 400, "unsupported");
  if (support === "denied") throw new ApiError("Benachrichtigungen sind für diese Seite blockiert. Erlaube sie in den Browser-Einstellungen und versuch es noch einmal.", 403, "denied");

  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new ApiError("Ohne deine Erlaubnis kann Pie dich nicht erinnern. Du kannst es jederzeit erneut versuchen.", 403, "denied");

  const reg = await registration();
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicEnv.vapidPublicKey) }));
  const json = subscription.toJSON();
  const response = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys, reminderHour }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string; code?: string } | null;
    throw new ApiError(body?.error ?? "Die Erinnerung konnte nicht eingerichtet werden.", response.status, body?.code ?? "error");
  }
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription().catch(() => null);
  const endpoint = subscription?.endpoint;
  await subscription?.unsubscribe().catch(() => undefined);
  await fetch("/api/push/subscribe", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(endpoint ? { endpoint } : {}),
  });
}
