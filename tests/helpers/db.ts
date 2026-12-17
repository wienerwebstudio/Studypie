import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";

/**
 * Minimaler Supabase-Nachbau für Tests: Rollen, auth.users, auth.uid() und das
 * Storage-Schema. Darauf werden die ECHTEN Migrationen aus supabase/migrations
 * eingespielt – die Policies werden also genau so getestet, wie sie live laufen.
 */
const SUPABASE_SHIM = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema auth;
  create schema storage;
  create schema extensions;

  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    raw_user_meta_data jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  );

  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;

  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null,
    owner uuid,
    created_at timestamptz not null default now(),
    unique (bucket_id, name)
  );
  alter table storage.objects enable row level security;

  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)]
  $$;

  grant usage on schema auth, storage, extensions to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant execute on function storage.foldername(text) to anon, authenticated, service_role;
  grant select, insert, update, delete on storage.objects to authenticated;
  grant select on storage.buckets to authenticated;
`;

export const MIGRATIONS_DIR = path.resolve(import.meta.dirname, "../../supabase/migrations");

export function listMigrations(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort();
}

export async function createTestDatabase(): Promise<PGlite> {
  const db = new PGlite({ extensions: { vector } });
  await db.exec(SUPABASE_SHIM);
  for (const file of listMigrations()) {
    const sql = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    try {
      await db.exec(sql);
    } catch (error) {
      throw new Error(`Migration ${file} ist fehlgeschlagen: ${(error as Error).message}`);
    }
  }
  return db;
}

export async function createUser(db: PGlite, email: string): Promise<string> {
  const result = await db.query<{ id: string }>(
    "insert into auth.users (email) values ($1) returning id",
    [email],
  );
  const row = result.rows[0];
  if (!row) throw new Error("User konnte nicht angelegt werden");
  return row.id;
}

type Role = "authenticated" | "anon";

/** Führt SQL als eingeloggte Nutzerin (bzw. anonym) aus – wie PostgREST es tut. */
export async function asRole<T>(
  db: PGlite,
  role: Role,
  userId: string | null,
  run: (query: <R>(sql: string, params?: unknown[]) => Promise<R[]>) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
    await tx.exec(`set local role ${role}`);
    const query = async <R,>(sql: string, params: unknown[] = []): Promise<R[]> => {
      const result = await tx.query<R>(sql, params);
      return result.rows;
    };
    return run(query);
  });
}

export function asUser<T>(
  db: PGlite,
  userId: string,
  run: (query: <R>(sql: string, params?: unknown[]) => Promise<R[]>) => Promise<T>,
): Promise<T> {
  return asRole(db, "authenticated", userId, run);
}

/** Erwartet, dass die Aktion von Postgres abgelehnt wird (RLS / fehlende Rechte). */
export async function expectDenied(action: () => Promise<unknown>): Promise<string> {
  try {
    await action();
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("Erwartet: Zugriff verweigert – die Aktion war aber erfolgreich.");
}
