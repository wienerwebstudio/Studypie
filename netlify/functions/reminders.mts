// Netlify Scheduled Function: ruft stündlich die Erinnerungs-Route der App auf.
// Benötigt die Umgebungsvariable CRON_SECRET (und für Push die VAPID-Schlüssel).
import type { Config } from "@netlify/functions";

export default async function reminders(): Promise<Response> {
  const base = process.env.URL ?? process.env.NEXT_PUBLIC_SITE_URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.log("[studypie] Erinnerungen übersprungen: URL oder CRON_SECRET fehlt.");
    return new Response("skipped");
  }
  const response = await fetch(`${base.replace(/\/+$/, "")}/api/cron/reminders`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}` },
  });
  console.log("[studypie] Erinnerungen:", response.status, await response.text());
  return new Response("ok");
}

export const config: Config = {
  schedule: "@hourly",
};
