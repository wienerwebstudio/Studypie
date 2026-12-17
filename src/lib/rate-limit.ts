import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { RateLimitedError } from "@/lib/ai/errors";

/** Limits pro Nutzerin und Zeitfenster. Gezählt wird in Postgres (check_rate_limit). */
export const RATE_LIMITS = {
  chat: { max: 40, windowSeconds: 600 },
  generate: { max: 30, windowSeconds: 600 },
  ocr: { max: 400, windowSeconds: 3600 },
  ingest: { max: 300, windowSeconds: 3600 },
  embed: { max: 600, windowSeconds: 3600 },
  write: { max: 600, windowSeconds: 600 },
  account: { max: 5, windowSeconds: 3600 },
} as const;

export type RateLimitBucket = keyof typeof RATE_LIMITS;

export async function enforceRateLimit(supabase: SupabaseClient, bucket: RateLimitBucket): Promise<void> {
  const limit = RATE_LIMITS[bucket];
  const { data, error } = await supabase.rpc("check_rate_limit", {
    p_bucket: bucket,
    p_max: limit.max,
    p_window_seconds: limit.windowSeconds,
  });
  if (error) {
    // Lieber eine Anfrage durchlassen als die App lahmlegen – aber sichtbar loggen.
    console.error("[studypie] Rate-Limit-Prüfung fehlgeschlagen:", error.message);
    return;
  }
  if (data === false) throw new RateLimitedError();
}
