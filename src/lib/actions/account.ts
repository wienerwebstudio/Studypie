"use server";

import { redirect } from "next/navigation";
import { STORAGE_BUCKET } from "@/lib/documents";
import { isServiceRoleConfigured } from "@/lib/env.server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

const DELETE_CONFIRMATION = "LÖSCHEN";

/**
 * Löscht das Konto unwiderruflich:
 *  1. alle Dateien im Storage (Ordner <user_id>/…)
 *  2. den Auth-User – dadurch löscht Postgres per ON DELETE CASCADE sämtliche Zeilen
 *     (Fächer, Unterlagen, Abschnitte inkl. Embeddings, Karten, Chats, Verbrauch, Push-Abos …)
 */
export async function deleteAccountAction(confirmation: string): Promise<ActionResult> {
  if (confirmation.trim().toUpperCase() !== DELETE_CONFIRMATION) {
    return { ok: false, error: `Bitte tippe ${DELETE_CONFIRMATION} ein, um das Löschen zu bestätigen.` };
  }
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) redirect("/login");
  await enforceRateLimit(supabase, "account");

  if (!isServiceRoleConfigured()) {
    return {
      ok: false,
      error: "Das Konto kann gerade nicht gelöscht werden, weil der Server nicht vollständig eingerichtet ist (SUPABASE_SERVICE_ROLE_KEY fehlt).",
    };
  }
  const admin = createSupabaseAdminClient();
  const bucket = admin.storage.from(STORAGE_BUCKET);

  // 1) Dateien: erst die bekannten Pfade, dann zur Sicherheit den ganzen Ordner durchsuchen.
  const paths = new Set<string>();
  const { data: documents } = await admin.from("documents").select("storage_path").eq("user_id", user.id);
  for (const doc of (documents ?? []) as Array<{ storage_path: string | null }>) {
    if (doc.storage_path) paths.add(doc.storage_path);
  }
  const { data: folders } = await bucket.list(user.id, { limit: 1000 });
  for (const folder of folders ?? []) {
    const prefix = `${user.id}/${folder.name}`;
    if (folder.id) {
      paths.add(prefix);
      continue;
    }
    const { data: files } = await bucket.list(prefix, { limit: 1000 });
    for (const file of files ?? []) paths.add(`${prefix}/${file.name}`);
  }
  const all = [...paths];
  for (let i = 0; i < all.length; i += 100) {
    const { error } = await bucket.remove(all.slice(i, i + 100));
    if (error) {
      console.error("[studypie] Dateien konnten nicht gelöscht werden:", error.message);
      return { ok: false, error: "Deine Dateien konnten nicht vollständig gelöscht werden. Bitte versuch es noch einmal." };
    }
  }

  // 2) Auth-User löschen → alle Datenbankzeilen verschwinden kaskadierend.
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    console.error("[studypie] Konto konnte nicht gelöscht werden:", deleteError.message);
    return { ok: false, error: "Das Konto konnte nicht gelöscht werden. Bitte versuch es noch einmal." };
  }

  await supabase.auth.signOut().catch(() => undefined);
  redirect("/login?hinweis=geloescht");
}
