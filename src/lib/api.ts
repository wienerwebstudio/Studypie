import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { z } from "zod";
import { AppError } from "@/lib/ai/errors";
import { toAppError } from "@/lib/ai/client";
import { enforceRateLimit, type RateLimitBucket } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface ApiContext {
  supabase: SupabaseClient;
  user: User;
  request: NextRequest;
}

export function jsonError(message: string, status = 400, code = "error"): NextResponse {
  return NextResponse.json({ error: message, code }, { status, headers: { "Cache-Control": "no-store" } });
}

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function errorResponse(error: unknown): NextResponse {
  const appError = error instanceof AppError ? error : toAppError(error);
  if (appError.status >= 500) console.error("[studypie] API-Fehler:", error);
  return jsonError(appError.message, appError.status, appError.code);
}

/** JSON-Body lesen und mit zod prüfen. */
export async function parseBody<S extends z.ZodType>(request: NextRequest, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new AppError("Die Anfrage war kein gültiges JSON.", 400, "invalid_json");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new AppError(first?.message ?? "Ungültige Eingabe.", 400, "invalid_input");
  }
  return parsed.data;
}

/**
 * Rahmen für alle API-Routen: Login prüfen, Rate-Limit anwenden, Fehler einheitlich beantworten.
 * Die Handler arbeiten mit dem Supabase-Client der Nutzerin – RLS bleibt immer aktiv.
 */
export function withUser(
  bucket: RateLimitBucket | null,
  handler: (context: ApiContext) => Promise<Response>,
): (request: NextRequest) => Promise<Response> {
  return async (request) => {
    try {
      const supabase = await createSupabaseServerClient();
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) return jsonError("Bitte melde dich neu an.", 401, "unauthorized");
      if (bucket) await enforceRateLimit(supabase, bucket);
      return await handler({ supabase, user: data.user, request });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export const uuidSchema = z.uuid({ error: "Ungültige ID." });
