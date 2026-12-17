import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";
  return value;
}

/** Ziel der Links aus Bestätigungs- und Passwort-Mails (PKCE: ?code=…). */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, origin));
    }
  }
  // Die E-Mail ist an dieser Stelle bereits bestätigt – nur die Session fehlt
  // (z. B. Link in einem anderen Browser geöffnet). Also: einfach anmelden lassen.
  const hint = next === "/passwort-neu" ? "link-ungueltig" : "bestaetigt";
  return NextResponse.redirect(new URL(`/login?hinweis=${hint}`, origin));
}
