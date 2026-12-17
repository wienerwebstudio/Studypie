import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { listMigrations, MIGRATIONS_DIR } from "./helpers/db";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.(ts|tsx|mts)$/.test(name) ? [full] : [];
  });
}

const files = walk(SRC).map((file) => ({ file: path.relative(ROOT, file), source: readFileSync(file, "utf8") }));
const isClient = (source: string) => /^\s*["']use client["']/.test(source);

const SECRET_NAMES = ["ANTHROPIC_API_KEY", "SUPABASE_SERVICE_ROLE_KEY", "VOYAGE_API_KEY", "VAPID_PRIVATE_KEY", "CRON_SECRET"];

describe("Geheimnisse bleiben auf dem Server", () => {
  it("geheime Umgebungsvariablen werden nur in src/lib/env.server.ts gelesen", () => {
    const offenders = files
      .filter(({ file }) => file !== path.join("src", "lib", "env.server.ts"))
      .filter(({ source }) => SECRET_NAMES.some((name) => new RegExp(`process\\.env\\.${name}\\b`).test(source)))
      .map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it("env.server.ts, Admin-Client und Claude-Client sind als server-only markiert", () => {
    for (const file of ["src/lib/env.server.ts", "src/lib/supabase/admin.ts", "src/lib/ai/client.ts", "src/lib/push.ts", "src/lib/ai/embeddings.ts"]) {
      const source = readFileSync(path.join(ROOT, file), "utf8");
      expect(source, file).toMatch(/import "server-only";/);
    }
  });

  it("keine Client-Komponente importiert Server-Geheimnisse, den Admin-Client oder das Anthropic-SDK", () => {
    const forbidden = [/@\/lib\/env\.server/, /@\/lib\/supabase\/admin/, /from "@anthropic-ai\/sdk/, /from "web-push"/, /@\/lib\/ai\/client/];
    const offenders = files
      .filter(({ source }) => isClient(source))
      .filter(({ source }) => forbidden.some((pattern) => pattern.test(source.replace(/import type [^;]+;/g, ""))))
      .map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it("nur NEXT_PUBLIC_-Variablen stehen in der Browser-Konfiguration", () => {
    const env = readFileSync(path.join(SRC, "lib", "env.ts"), "utf8");
    const used = [...env.matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((match) => match[1] as string);
    expect(used.length).toBeGreaterThan(0);
    expect(used.every((name) => name.startsWith("NEXT_PUBLIC_"))).toBe(true);
  });

  it(".env.example enthält nur Platzhalter", () => {
    const example = readFileSync(path.join(ROOT, ".env.example"), "utf8");
    expect(example).not.toMatch(/sk-ant-[A-Za-z0-9_-]{10,}/);
    expect(example).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}\./);
    expect(readFileSync(path.join(ROOT, ".gitignore"), "utf8")).toMatch(/^\.env\*$/m);
  });
});

describe("API-Routen sind geschützt", () => {
  const routes = files.filter(({ file }) => /src[\\/]app[\\/]api[\\/].*route\.ts$/.test(file));

  it("es gibt API-Routen", () => {
    expect(routes.length).toBeGreaterThanOrEqual(12);
  });

  it("jede Route prüft den Login über withUser() – außer dem Cron-Job mit eigenem Geheimnis", () => {
    const unprotected = routes
      .filter(({ source }) => !/withUser\(/.test(source))
      .map(({ file }) => file.replace(/\\/g, "/"));
    expect(unprotected).toEqual(["src/app/api/cron/reminders/route.ts"]);
    const cron = routes.find(({ file }) => file.includes("cron"))!.source;
    expect(cron).toMatch(/timingSafeEqual/);
    expect(cron).toMatch(/cronSecret/);
  });

  it("jede geschützte Route hat ein Rate-Limit", () => {
    const withoutLimit = routes
      .filter(({ source }) => /withUser\(/.test(source))
      .filter(({ source }) => /withUser\(\s*null/.test(source))
      .map(({ file }) => file);
    expect(withoutLimit).toEqual([]);
  });

  it("alle KI-Routen prüfen das Monatslimit, bevor Claude aufgerufen wird", () => {
    const aiRoutes = routes.filter(({ source }) => /callClaude|getAnthropic|generate(Summary|Flashcards|Quiz)|embedTexts/.test(source));
    expect(aiRoutes.length).toBeGreaterThanOrEqual(4);
    for (const { file, source } of aiRoutes) expect(source, file).toMatch(/assertWithinBudget\(/);
  });

  it("Server Actions prüfen Login und Rate-Limit", () => {
    const actions = files.filter(({ file, source }) => /^\s*["']use server["']/.test(source) && !file.includes("(auth)"));
    expect(actions.length).toBeGreaterThanOrEqual(6);
    for (const { file, source } of actions) {
      expect(source, file).toMatch(/auth\.getUser\(\)/);
      expect(source, file).toMatch(/enforceRateLimit\(/);
    }
  });
});

describe("Migrationen", () => {
  it("jede Tabelle mit user_id hängt mit ON DELETE CASCADE am Auth-User (Konto löschen = alles weg)", () => {
    const sql = listMigrations()
      .map((file) => readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"))
      .join("\n");
    const tables = [...sql.matchAll(/create table public\.(\w+) \(([\s\S]*?)\n\);/g)];
    expect(tables.length).toBe(17);
    for (const [, name, body] of tables) {
      const owner = name === "profiles" ? /id uuid primary key references auth\.users \(id\) on delete cascade/ : /user_id uuid not null(?: default auth\.uid\(\))? references auth\.users \(id\) on delete cascade/;
      expect(body, `Tabelle ${name}`).toMatch(owner);
    }
  });

  it("SECURITY DEFINER wird nur mit festem search_path verwendet", () => {
    for (const file of listMigrations()) {
      const sql = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      const functions = sql.split(/create or replace function/).slice(1);
      for (const fn of functions) {
        if (/security definer/.test(fn)) expect(fn, file).toMatch(/set search_path = ''/);
      }
    }
  });
});
