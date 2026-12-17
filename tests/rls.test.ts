import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asRole, asUser, createTestDatabase, createUser, expectDenied } from "./helpers/db";

/**
 * RLS-Tests gegen ein echtes Postgres (PGlite) mit den Original-Migrationen.
 * Anna und Berta sind zwei Nutzerinnen – keine darf je Daten der anderen sehen oder ändern.
 */
let db: PGlite;
let anna: string;
let berta: string;
let annaSubject: string;
let bertaSubject: string;
let annaDocument: string;
let annaCard: string;
let annaQuestion: string;
let annaThread: string;

const USER_TABLES = [
  "subjects",
  "documents",
  "chunks",
  "summaries",
  "flashcards",
  "review_logs",
  "quiz_questions",
  "quiz_attempts",
  "quiz_answers",
  "chat_threads",
  "chat_messages",
  "study_plan_items",
  "study_sessions",
  "ai_usage",
  "push_subscriptions",
] as const;

beforeAll(async () => {
  db = await createTestDatabase();
  anna = await createUser(db, "anna@example.com");
  berta = await createUser(db, "berta@example.com");

  annaSubject = await asUser(db, anna, async (q) => {
    const rows = await q<{ id: string }>("insert into public.subjects (name) values ('Entwicklungspsychologie') returning id");
    return rows[0]!.id;
  });
  bertaSubject = await asUser(db, berta, async (q) => {
    const rows = await q<{ id: string }>("insert into public.subjects (name) values ('Bertas Fach') returning id");
    return rows[0]!.id;
  });

  await asUser(db, anna, async (q) => {
    annaDocument = (
      await q<{ id: string }>(
        `insert into public.documents (subject_id, title, file_name, mime_type, kind)
         values ($1, 'Skript', 'skript.pdf', 'application/pdf', 'pdf') returning id`,
        [annaSubject],
      )
    )[0]!.id;
    await q(
      `insert into public.chunks (subject_id, document_id, chunk_index, page_from, page_to, content)
       values ($1, $2, 0, 1, 1, 'Piaget beschreibt vier Stadien der kognitiven Entwicklung.'),
              ($1, $2, 1, 2, 2, 'Bowlby begründete die Bindungstheorie. Ainsworth entwickelte den Fremde-Situations-Test.')`,
      [annaSubject, annaDocument],
    );
    annaCard = (
      await q<{ id: string }>(
        "insert into public.flashcards (subject_id, document_id, front, back) values ($1, $2, 'Wer begründete die Bindungstheorie?', 'John Bowlby') returning id",
        [annaSubject, annaDocument],
      )
    )[0]!.id;
    annaQuestion = (
      await q<{ id: string }>(
        `insert into public.quiz_questions (subject_id, question_type, question, correct_bool)
         values ($1, 'true_false', 'Piaget beschreibt vier Stadien.', true) returning id`,
        [annaSubject],
      )
    )[0]!.id;
    annaThread = (
      await q<{ id: string }>("insert into public.chat_threads (subject_id) values ($1) returning id", [annaSubject])
    )[0]!.id;
    await q("insert into public.chat_messages (thread_id, role, content) values ($1, 'user', 'Hallo Pie')", [annaThread]);
    await q(
      "insert into public.summaries (subject_id, document_id, title, content) values ($1, $2, 'Kapitel 1', 'Kurzfassung')",
      [annaSubject, annaDocument],
    );
    await q(
      "insert into public.review_logs (card_id, subject_id, rating, state, due, stability, difficulty) values ($1, $2, 3, 0, now(), 1, 5)",
      [annaCard, annaSubject],
    );
    const attempt = (
      await q<{ id: string }>("insert into public.quiz_attempts (subject_id, mode) values ($1, 'quiz') returning id", [annaSubject])
    )[0]!.id;
    await q("insert into public.quiz_answers (attempt_id, question_id, given, is_correct) values ($1, $2, 'true', true)", [
      attempt,
      annaQuestion,
    ]);
    await q(
      "insert into public.study_plan_items (subject_id, plan_date, kind, title) values ($1, current_date, 'cards', 'Karten lernen')",
      [annaSubject],
    );
    await q("insert into public.study_sessions (subject_id, kind, local_date) values ($1, 'flashcards', current_date)", [annaSubject]);
    await q("insert into public.ai_usage (feature, model, input_tokens, output_tokens) values ('chat', 'claude-sonnet-5-5', 100, 50)");
    await q("insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://push.example/anna', 'k', 'a')");
  });
}, 120_000);

afterAll(async () => {
  await db.close();
});

describe("RLS ist auf allen Tabellen aktiv", () => {
  it("jede Tabelle im Schema public hat Row Level Security eingeschaltet", async () => {
    const result = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select c.relname, c.relrowsecurity
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' order by c.relname`,
    );
    expect(result.rows.length).toBeGreaterThanOrEqual(17);
    const unprotected = result.rows.filter((row) => !row.relrowsecurity).map((row) => row.relname);
    expect(unprotected).toEqual([]);
  });

  it("jede Tabelle außer rate_limits hat mindestens eine Policy", async () => {
    const result = await db.query<{ relname: string; policies: number }>(
      `select c.relname, count(p.polname)::int as policies
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       left join pg_policy p on p.polrelid = c.oid
       where n.nspname = 'public' and c.relkind = 'r'
       group by c.relname`,
    );
    const without = result.rows.filter((row) => row.policies === 0).map((row) => row.relname);
    expect(without).toEqual(["rate_limits"]);
  });
});

describe("Trennung zwischen Nutzerinnen", () => {
  it("legt beim Registrieren automatisch genau ein eigenes Profil an", async () => {
    const own = await asUser(db, anna, (q) => q<{ id: string }>("select id from public.profiles"));
    expect(own.map((row) => row.id)).toEqual([anna]);
  });

  it.each(USER_TABLES)("Berta sieht keine Zeilen von Anna in %s", async (table) => {
    const annaRows = await asUser(db, anna, (q) => q<{ n: number }>(`select count(*)::int as n from public.${table}`));
    expect(annaRows[0]!.n).toBeGreaterThan(0);
    const bertaRows = await asUser(db, berta, (q) => q<{ user_id: string }>(`select user_id from public.${table}`));
    expect(bertaRows.every((row) => row.user_id === berta)).toBe(true);
    expect(bertaRows.some((row) => row.user_id === anna)).toBe(false);
  });

  it("Berta kann Annas Karte weder ändern noch löschen", async () => {
    await asUser(db, berta, async (q) => {
      const updated = await q("update public.flashcards set front = 'gehackt' where id = $1 returning id", [annaCard]);
      const deleted = await q("delete from public.flashcards where id = $1 returning id", [annaCard]);
      expect(updated).toHaveLength(0);
      expect(deleted).toHaveLength(0);
    });
    const still = await asUser(db, anna, (q) => q<{ front: string }>("select front from public.flashcards where id = $1", [annaCard]));
    expect(still[0]?.front).toBe("Wer begründete die Bindungstheorie?");
  });

  it("Berta kann keine Karte in Annas Fach einschleusen", async () => {
    const message = await expectDenied(() =>
      asUser(db, berta, (q) =>
        q("insert into public.flashcards (subject_id, front, back) values ($1, 'x', 'y')", [annaSubject]),
      ),
    );
    expect(message).toMatch(/row-level security/i);
  });

  it("niemand kann Zeilen für eine andere user_id anlegen", async () => {
    const message = await expectDenied(() =>
      asUser(db, berta, (q) => q("insert into public.subjects (user_id, name) values ($1, 'Fremdes Fach')", [anna])),
    );
    expect(message).toMatch(/row-level security/i);
  });

  it("eigene Zeilen lassen sich nicht an fremde Dokumente oder Threads hängen", async () => {
    const viaDocument = await expectDenied(() =>
      asUser(db, berta, (q) =>
        q("insert into public.flashcards (subject_id, document_id, front, back) values ($1, $2, 'x', 'y')", [
          bertaSubject,
          annaDocument,
        ]),
      ),
    );
    expect(viaDocument).toMatch(/row-level security/i);

    const viaThread = await expectDenied(() =>
      asUser(db, berta, (q) =>
        q("insert into public.chat_messages (thread_id, role, content) values ($1, 'user', 'Hi')", [annaThread]),
      ),
    );
    expect(viaThread).toMatch(/row-level security/i);
  });

  it("Berta kann eine eigene Zeile nicht zu Anna verschieben", async () => {
    const message = await expectDenied(() =>
      asUser(db, berta, (q) => q("update public.subjects set user_id = $1 where id = $2", [anna, bertaSubject])),
    );
    expect(message).toMatch(/row-level security/i);
  });

  it("das Profil einer anderen Person ist unsichtbar und unveränderbar", async () => {
    await asUser(db, berta, async (q) => {
      const rows = await q("select id from public.profiles where id = $1", [anna]);
      expect(rows).toHaveLength(0);
      const updated = await q("update public.profiles set xp = 99999 where id = $1 returning id", [anna]);
      expect(updated).toHaveLength(0);
    });
  });
});

describe("anonyme Zugriffe", () => {
  it.each([...USER_TABLES, "profiles", "rate_limits"])("anon hat keinen Zugriff auf %s", async (table) => {
    const message = await expectDenied(() => asRole(db, "anon", null, (q) => q(`select * from public.${table} limit 1`)));
    expect(message).toMatch(/permission denied/i);
  });

  it("anon darf keine RPC-Funktionen ausführen", async () => {
    const message = await expectDenied(() => asRole(db, "anon", null, (q) => q("select * from public.get_subject_stats()")));
    expect(message).toMatch(/permission denied/i);
  });
});

describe("besondere Tabellen", () => {
  it("das Verbrauchsprotokoll kann nicht geändert oder gelöscht werden", async () => {
    const update = await expectDenied(() => asUser(db, anna, (q) => q("update public.ai_usage set input_tokens = 0")));
    expect(update).toMatch(/permission denied/i);
    const remove = await expectDenied(() => asUser(db, anna, (q) => q("delete from public.ai_usage")));
    expect(remove).toMatch(/permission denied/i);
  });

  it("rate_limits ist nur über check_rate_limit() erreichbar", async () => {
    const direct = await expectDenied(() => asUser(db, anna, (q) => q("select * from public.rate_limits")));
    expect(direct).toMatch(/permission denied/i);

    const results = await asUser(db, anna, async (q) => {
      const out: boolean[] = [];
      for (let i = 0; i < 4; i += 1) {
        const rows = await q<{ ok: boolean }>("select public.check_rate_limit('test', 3, 3600) as ok");
        out.push(rows[0]!.ok);
      }
      return out;
    });
    expect(results).toEqual([true, true, true, false]);

    // Bertas Zähler ist davon unabhängig.
    const bertaFirst = await asUser(db, berta, (q) => q<{ ok: boolean }>("select public.check_rate_limit('test', 3, 3600) as ok"));
    expect(bertaFirst[0]!.ok).toBe(true);
  });
});

describe("RPC-Funktionen respektieren RLS", () => {
  it("match_chunks findet nur eigene Abschnitte (deutsche Volltextsuche)", async () => {
    const annaHits = await asUser(db, anna, (q) =>
      q<{ content: string }>("select content from public.match_chunks($1, 'Wer begründete die Bindungstheorie?')", [annaSubject]),
    );
    expect(annaHits.length).toBeGreaterThan(0);
    expect(annaHits[0]!.content).toContain("Bowlby");

    const bertaHits = await asUser(db, berta, (q) =>
      q("select content from public.match_chunks($1, 'Bindungstheorie Bowlby')", [annaSubject]),
    );
    expect(bertaHits).toHaveLength(0);
  });

  it("match_chunks nutzt Embeddings, wenn vorhanden", async () => {
    const vec = (hot: number) => `[${Array.from({ length: 1024 }, (_, i) => (i === hot ? 1 : 0)).join(",")}]`;
    await asUser(db, anna, async (q) => {
      await q("update public.chunks set embedding = $1::extensions.vector where chunk_index = 0", [vec(0)]);
      await q("update public.chunks set embedding = $1::extensions.vector where chunk_index = 1", [vec(1)]);
      const hits = await q<{ chunk_index: number }>(
        "select chunk_index from public.match_chunks($1, '', $2::extensions.vector, 1)",
        [annaSubject, vec(1)],
      );
      expect(hits.map((h) => h.chunk_index)).toEqual([1]);
    });
  });

  it("get_subject_stats liefert nur eigene Fächer", async () => {
    const stats = await asUser(db, berta, (q) => q<{ subject_id: string; cards_total: number }>("select * from public.get_subject_stats()"));
    expect(stats.map((s) => s.subject_id)).toEqual([bertaSubject]);
    expect(stats[0]!.cards_total).toBe(0);

    const annaStats = await asUser(db, anna, (q) =>
      q<{ cards_total: number; cards_new: number; documents_count: number; questions_total: number }>(
        "select * from public.get_subject_stats()",
      ),
    );
    expect(annaStats[0]).toMatchObject({ cards_total: 1, cards_new: 1, documents_count: 1, questions_total: 1 });
  });

  it("record_study_activity verbucht XP und Streak nur für die eigene Person", async () => {
    const profile = await asUser(db, berta, async (q) => {
      await q("select public.record_study_activity('flashcards', $1, 10, 8, 300, 20, current_date - 1)", [bertaSubject]);
      const rows = await q<{ xp: number; streak_current: number; streak_longest: number }>(
        "select * from public.record_study_activity('quiz', $1, 5, 5, 120, 15, current_date)",
        [bertaSubject],
      );
      return rows[0]!;
    });
    expect(profile).toMatchObject({ xp: 35, streak_current: 2, streak_longest: 2 });

    const annaProfile = await asUser(db, anna, (q) => q<{ xp: number }>("select xp from public.profiles"));
    expect(annaProfile[0]!.xp).toBe(0);
  });

  it("record_study_activity lehnt fremde Fächer ab", async () => {
    const message = await expectDenied(() =>
      asUser(db, berta, (q) => q("select public.record_study_activity('quiz', $1, 1, 1, 10, 5, current_date)", [annaSubject])),
    );
    expect(message).toMatch(/row-level security/i);
  });

  it("get_usage_summary summiert nur den eigenen Verbrauch", async () => {
    const annaUsage = await asUser(db, anna, (q) =>
      q<{ total_tokens: string | number }>("select * from public.get_usage_summary(now() - interval '1 day')"),
    );
    expect(Number(annaUsage[0]!.total_tokens)).toBe(150);
    const bertaUsage = await asUser(db, berta, (q) => q("select * from public.get_usage_summary(now() - interval '1 day')"));
    expect(bertaUsage).toHaveLength(0);
  });
});

describe("Storage-Policies", () => {
  it("Dateien sind nur im eigenen Ordner erlaubt und nur dort sichtbar", async () => {
    await asUser(db, anna, (q) =>
      q("insert into storage.objects (bucket_id, name, owner) values ('documents', $1, $2)", [`${anna}/doc-1/skript.pdf`, anna]),
    );
    const foreign = await expectDenied(() =>
      asUser(db, berta, (q) =>
        q("insert into storage.objects (bucket_id, name, owner) values ('documents', $1, $2)", [`${anna}/doc-2/boese.pdf`, berta]),
      ),
    );
    expect(foreign).toMatch(/row-level security/i);

    const bertaView = await asUser(db, berta, (q) => q("select name from storage.objects"));
    expect(bertaView).toHaveLength(0);
    const annaView = await asUser(db, anna, (q) => q("select name from storage.objects"));
    expect(annaView).toHaveLength(1);
  });
});

describe("Kaskadierendes Löschen", () => {
  it("mit dem Account verschwinden alle Daten inklusive Embeddings", async () => {
    const carla = await createUser(db, "carla@example.com");
    await asUser(db, carla, async (q) => {
      const subject = (await q<{ id: string }>("insert into public.subjects (name) values ('Temp') returning id"))[0]!.id;
      const doc = (
        await q<{ id: string }>(
          "insert into public.documents (subject_id, title, file_name, mime_type, kind) values ($1, 'T', 't.pdf', 'application/pdf', 'pdf') returning id",
          [subject],
        )
      )[0]!.id;
      await q("insert into public.chunks (subject_id, document_id, chunk_index, content) values ($1, $2, 0, 'Inhalt')", [subject, doc]);
      await q("insert into public.flashcards (subject_id, front, back) values ($1, 'a', 'b')", [subject]);
    });
    await db.query("delete from auth.users where id = $1", [carla]);
    for (const table of ["profiles", "subjects", "documents", "chunks", "flashcards"]) {
      const column = table === "profiles" ? "id" : "user_id";
      const rows = await db.query<{ n: number }>(`select count(*)::int as n from public.${table} where ${column} = $1`, [carla]);
      expect(rows.rows[0]!.n).toBe(0);
    }
  });
});
