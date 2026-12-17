import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";

/** Seiten, die ohne Login erreichbar sind. */
const PUBLIC_PATHS = ["/login", "/registrieren", "/passwort-vergessen", "/datenschutz", "/offline", "/setup"];
const AUTH_ONLY_PATHS = ["/login", "/registrieren", "/passwort-vergessen"];

function matches(pathname: string, paths: string[]): boolean {
  return paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // Ohne Supabase-Konfiguration: freundliche Einrichtungsseite statt Absturz.
  if (!isSupabaseConfigured()) {
    if (pathname === "/setup" || pathname === "/datenschutz" || pathname === "/offline") {
      return NextResponse.next();
    }
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "StudyPie ist noch nicht eingerichtet." }, { status: 503 });
    }
    return NextResponse.redirect(new URL("/setup", request.url));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  // Wichtig: getUser() frischt abgelaufene Tokens auf und prüft sie serverseitig.
  const { data } = await supabase.auth.getUser();
  const user = data.user;

  const isApi = pathname.startsWith("/api/");
  const isAuthFlow = pathname.startsWith("/auth/");
  const isPublic = matches(pathname, PUBLIC_PATHS);

  if (!user && !isPublic && !isAuthFlow && !isApi) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (pathname !== "/") url.searchParams.set("weiter", pathname);
    return withCookies(NextResponse.redirect(url), response);
  }

  if (user && matches(pathname, AUTH_ONLY_PATHS)) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return withCookies(NextResponse.redirect(url), response);
  }

  return response;
}

/** Aufgefrischte Session-Cookies auch bei Redirects mitgeben. */
function withCookies(target: NextResponse, source: NextResponse): NextResponse {
  for (const cookie of source.cookies.getAll()) target.cookies.set(cookie);
  return target;
}

export const config = {
  matcher: [
    // Alles außer statischen Dateien, Bildern, Service Worker, Manifest und Icons.
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icons/|pdf.worker.min.mjs|apple-touch-icon.png|icon.png|apple-icon.png|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
