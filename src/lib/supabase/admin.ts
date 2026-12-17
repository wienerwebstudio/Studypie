import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { isServiceRoleConfigured, serverEnv } from "@/lib/env.server";

/**
 * Admin-Client mit Service-Role-Key – umgeht RLS!
 * Nur für: Account-Löschung, Push-Erinnerungen (Cron) und das Seed-Skript.
 */
export function createSupabaseAdminClient(): SupabaseClient {
  if (!isServiceRoleConfigured()) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY ist nicht gesetzt.");
  }
  return createClient(publicEnv.supabaseUrl, serverEnv.supabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
