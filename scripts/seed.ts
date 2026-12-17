/**
 * Seed-Skript: legt das Beispielfach „Entwicklungspsychologie“ mit Demo-Skript,
 * Zusammenfassung, Karteikarten, Quizfragen und Lernplan an.
 *
 *   npm run seed -- deine@email.at              (Konto muss schon existieren)
 *   npm run seed -- deine@email.at EinPasswort  (legt das Konto bei Bedarf an)
 *
 * Mehrfaches Ausführen ersetzt das Demo-Fach (eigene Fächer bleiben unberührt).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { addDays, localDateString } from "../src/lib/dates";
import { estimateTokens } from "../src/lib/extract/chunk";
import { createScheduler, reviewCard, type FsrsFields } from "../src/lib/fsrs";
import { buildUnits, createPlan } from "../src/lib/plan";
import { DEMO_CARDS, DEMO_DOCUMENT_TITLE, DEMO_MARKER, DEMO_PAGES, DEMO_QUESTIONS, DEMO_SUBJECT, DEMO_SUMMARY } from "./seed-data";

config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

function fail(message: string): never {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

function check<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error || result.data === null) fail(`${what} fehlgeschlagen: ${result.error?.message ?? "keine Daten"}`);
  return result.data;
}

async function findOrCreateUser(admin: SupabaseClient, email: string, password: string | undefined): Promise<string> {
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) fail(`Konten konnten nicht gelesen werden: ${error.message}`);
    const match = data.users.find((user) => user.email?.toLowerCase() === email);
    if (match) return match.id;
    if (data.users.length < 200) break;
  }
  if (!password) {
    fail(`Kein Konto mit ${email} gefunden. Registriere dich zuerst in der App – oder gib ein Passwort mit an:\n  npm run seed -- ${email} DeinPasswort`);
  }
  if (password.length < 8) fail("Das Passwort braucht mindestens 8 Zeichen.");
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: email.split("@")[0] },
  });
  if (error || !data.user) fail(`Konto konnte nicht angelegt werden: ${error?.message ?? "unbekannter Fehler"}`);
  console.log(`✓ Konto ${email} angelegt`);
  return data.user.id;
}

/** Ein paar Karten bekommen eine Lernhistorie, damit Dashboard und Statistik gleich lebendig aussehen. */
function simulatedState(reviews: number, startDaysAgo: number): FsrsFields {
  const scheduler = createScheduler({ fuzz: false });
  let at = new Date(Date.now() - startDaysAgo * 86_400_000);
  let card: FsrsFields = {
    due: at.toISOString(),
    stability: 0,
    difficulty: 0,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: 0,
    lapses: 0,
    state: 0,
    last_review: null,
  };
  for (let i = 0; i < reviews; i += 1) {
    card = reviewCard(card, 3, at, scheduler).card;
    at = new Date(card.due);
  }
  return card;
}

async function main(): Promise<void> {
  const [emailArg, password] = process.argv.slice(2);
  if (!emailArg || !emailArg.includes("@")) {
    fail("Bitte gib die E-Mail-Adresse deines StudyPie-Kontos an:\n  npm run seed -- deine@email.at");
  }
  if (!url || url.includes("dein-projekt") || !serviceKey || serviceKey.startsWith("dein-")) {
    fail("NEXT_PUBLIC_SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY müssen in .env.local eingetragen sein.");
  }
  const email = emailArg.toLowerCase();
  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const userId = await findOrCreateUser(admin, email, password);

  // Altes Demo-Fach entfernen (erkennbar an der Markierung in der Beschreibung).
  const { data: old } = await admin.from("subjects").select("id").eq("user_id", userId).like("description", `${DEMO_MARKER}%`);
  for (const row of (old ?? []) as Array<{ id: string }>) {
    await admin.from("subjects").delete().eq("id", row.id);
  }

  const { data: profile } = await admin.from("profiles").select("timezone").eq("id", userId).maybeSingle();
  const today = localDateString((profile as { timezone: string } | null)?.timezone);
  const examDate = addDays(today, 21);

  const subject = check(
    await admin.from("subjects").insert({ ...DEMO_SUBJECT, user_id: userId, exam_date: examDate }).select("id").single(),
    "Fach anlegen",
  ) as { id: string };

  const charCount = DEMO_PAGES.reduce((sum, page) => sum + page.text.length, 0);
  const document = check(
    await admin
      .from("documents")
      .insert({
        user_id: userId,
        subject_id: subject.id,
        title: DEMO_DOCUMENT_TITLE,
        file_name: "demo-skript-entwicklungspsychologie.pdf",
        mime_type: "application/pdf",
        kind: "pdf",
        storage_path: null,
        size_bytes: charCount,
        status: "ready",
        progress: 100,
        page_count: DEMO_PAGES.length,
        char_count: charCount,
        chunk_count: DEMO_PAGES.length,
      })
      .select("id")
      .single(),
    "Unterlage anlegen",
  ) as { id: string };

  check(
    await admin
      .from("chunks")
      .insert(
        DEMO_PAGES.map((page, index) => ({
          user_id: userId,
          subject_id: subject.id,
          document_id: document.id,
          chunk_index: index,
          page_from: page.page,
          page_to: page.page,
          heading: page.heading,
          content: page.text,
          token_estimate: estimateTokens(page.text),
        })),
      )
      .select("id"),
    "Abschnitte anlegen",
  );

  check(
    await admin
      .from("summaries")
      .insert({
        user_id: userId,
        subject_id: subject.id,
        document_id: document.id,
        title: DEMO_SUMMARY.title,
        page_from: 1,
        page_to: DEMO_PAGES.length,
        content: DEMO_SUMMARY.content,
        key_terms: DEMO_SUMMARY.key_terms,
        origin: "seed",
      })
      .select("id"),
    "Zusammenfassung anlegen",
  );

  // Karten 1–5: schon einmal gelernt und heute wieder fällig; 6–8: sitzen bereits; Rest: neu.
  const cards = DEMO_CARDS.map((card, index) => {
    // Wichtig: Alle Zeilen brauchen dieselben Spalten – bei gemischten Zeilen setzt die
    // Supabase-API fehlende Werte auf NULL statt auf den Standardwert.
    const state = index < 5 ? simulatedState(2, 10) : index < 8 ? simulatedState(3, 9) : simulatedState(0, 0);
    return {
      user_id: userId,
      subject_id: subject.id,
      document_id: document.id,
      card_type: card.card_type,
      front: card.front,
      back: card.back,
      explanation: card.explanation ?? null,
      source_page: card.page,
      source_label: `${DEMO_DOCUMENT_TITLE}, S. ${card.page}`,
      origin: "seed",
      ...state,
    };
  });
  check(await admin.from("flashcards").insert(cards).select("id"), "Karteikarten anlegen");

  check(
    await admin
      .from("quiz_questions")
      .insert(
        DEMO_QUESTIONS.map((question) => ({
          user_id: userId,
          subject_id: subject.id,
          document_id: document.id,
          question_type: question.question_type,
          question: question.question,
          options: question.options ?? [],
          correct_index: question.correct_index ?? null,
          correct_bool: question.correct_bool ?? null,
          correct_text: question.correct_text ?? null,
          accepted_answers: question.accepted_answers ?? [],
          explanation: question.explanation,
          source_page: question.page,
          source_label: `${DEMO_DOCUMENT_TITLE}, S. ${question.page}`,
          difficulty: question.difficulty,
          origin: "seed",
        })),
      )
      .select("id"),
    "Quizfragen anlegen",
  );

  const plan = createPlan(
    buildUnits([{ id: document.id, title: DEMO_DOCUMENT_TITLE, chunkCount: DEMO_PAGES.length, cards: DEMO_CARDS.length, questions: DEMO_QUESTIONS.length }]),
    { today, examDate, dailyMinutes: DEMO_SUBJECT.daily_minutes },
  );
  check(
    await admin
      .from("study_plan_items")
      .insert(
        plan.items.map((item) => ({
          user_id: userId,
          subject_id: subject.id,
          document_id: item.documentId,
          plan_date: item.date,
          kind: item.kind,
          title: item.title,
          minutes: item.minutes,
          position: item.position,
        })),
      )
      .select("id"),
    "Lernplan anlegen",
  );

  console.log(`\n✓ Beispielfach „${DEMO_SUBJECT.name}“ für ${email} angelegt:`);
  console.log(`  · 1 Demo-Skript mit ${DEMO_PAGES.length} Seiten und Zusammenfassung`);
  console.log(`  · ${DEMO_CARDS.length} Karteikarten (5 davon heute fällig)`);
  console.log(`  · ${DEMO_QUESTIONS.length} Quizfragen`);
  console.log(`  · Lernplan mit ${plan.items.length} Einheiten bis zur Demo-Prüfung am ${examDate}`);
  console.log("\nViel Spaß beim Ausprobieren! 🍒\n");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
