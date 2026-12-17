import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import type { Profile } from "@/lib/types";

/**
 * Supabase-Client für Server Components, Server Actions und Route Handler.
 * Läuft mit der Session der Nutzerin → Row Level Security schützt alle Abfragen.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();
  return createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // In Server Components können keine Cookies gesetzt werden – die Session
          // wird ohnehin in src/proxy.ts aufgefrischt.
        }
      },
    },
  });
}

/** Geprüfte Nutzerin (Token wird bei Supabase verifiziert) – einmal pro Request. */
export const getUser = cache(async (): Promise<User | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
});

export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (data) return data as Profile;
  // Sicherheitsnetz, falls der Trigger (noch) kein Profil angelegt hat.
  const { data: created } = await supabase
    .from("profiles")
    .upsert({ id: user.id }, { onConflict: "id" })
    .select("*")
    .maybeSingle();
  return (created as Profile | null) ?? null;
});

export async function requireProfile(): Promise<{ user: User; profile: Profile }> {
  const user = await requireUser();
  const profile = await getProfile();
  if (!profile) {
    throw new Error("Profil konnte nicht geladen werden. Sind die Datenbank-Migrationen eingespielt?");
  }
  return { user, profile };
}
