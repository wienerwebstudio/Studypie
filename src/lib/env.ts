/**
 * Zentrale Stelle für Umgebungsvariablen.
 * NEXT_PUBLIC_* dürfen in den Browser, alles andere wird nur serverseitig gelesen
 * (siehe src/lib/env.server.ts).
 */

const PLACEHOLDER_MARKERS = ["dein-", "your-", "placeholder", "changeme", "xxxx"];

export function isPlaceholder(value: string | undefined | null): boolean {
  if (!value) return true;
  const lower = value.trim().toLowerCase();
  if (lower.length === 0) return true;
  return PLACEHOLDER_MARKERS.some((marker) => lower.includes(marker));
}

export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, ""),
  vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "",
} as const;

export function isSupabaseConfigured(): boolean {
  return !isPlaceholder(publicEnv.supabaseUrl) && !isPlaceholder(publicEnv.supabaseAnonKey);
}

export function isPushConfigured(): boolean {
  return publicEnv.vapidPublicKey.length > 20;
}
