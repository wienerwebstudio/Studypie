import "server-only";
import { isPlaceholder } from "@/lib/env";

/** Server-Geheimnisse. Diese Datei darf nie in Client-Komponenten importiert werden. */
export const serverEnv = {
  get anthropicApiKey(): string {
    return process.env.ANTHROPIC_API_KEY ?? "";
  },
  get supabaseServiceRoleKey(): string {
    return process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  },
  get voyageApiKey(): string {
    return process.env.VOYAGE_API_KEY ?? "";
  },
  get voyageModel(): string {
    return process.env.VOYAGE_MODEL || "voyage-3.5";
  },
  get vapidPrivateKey(): string {
    return process.env.VAPID_PRIVATE_KEY ?? "";
  },
  get vapidSubject(): string {
    return process.env.VAPID_SUBJECT || "mailto:hallo@studypie.app";
  },
  get cronSecret(): string {
    return process.env.CRON_SECRET ?? "";
  },
};

export function isAnthropicConfigured(): boolean {
  return !isPlaceholder(serverEnv.anthropicApiKey);
}

export function isServiceRoleConfigured(): boolean {
  return !isPlaceholder(serverEnv.supabaseServiceRoleKey);
}

export function isEmbeddingConfigured(): boolean {
  return !isPlaceholder(serverEnv.voyageApiKey);
}
