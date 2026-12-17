import { withUser } from "@/lib/api";

export const maxDuration = 60;

/** Tabellen und Spalten, die in den Export kommen (Embeddings und Push-Schlüssel bewusst nicht). */
const TABLES: Array<{ name: string; columns: string; order: string }> = [
  { name: "subjects", columns: "*", order: "created_at" },
  { name: "documents", columns: "id, subject_id, title, file_name, kind, size_bytes, page_count, status, created_at", order: "created_at" },
  { name: "summaries", columns: "*", order: "created_at" },
  { name: "flashcards", columns: "*", order: "created_at" },
  { name: "quiz_questions", columns: "*", order: "created_at" },
  { name: "quiz_attempts", columns: "*", order: "started_at" },
  { name: "quiz_answers", columns: "*", order: "answered_at" },
  { name: "review_logs", columns: "*", order: "reviewed_at" },
  { name: "chat_threads", columns: "*", order: "created_at" },
  { name: "chat_messages", columns: "*", order: "created_at" },
  { name: "study_plan_items", columns: "*", order: "plan_date" },
  { name: "study_sessions", columns: "*", order: "created_at" },
  { name: "ai_usage", columns: "*", order: "created_at" },
];

const PAGE_SIZE = 1000;
const MAX_ROWS = 50_000;

/** DSGVO-Datenauskunft: alle eigenen Daten als JSON-Datei. Die Originaldateien liegen im Storage. */
export const GET = withUser("account", async ({ supabase, user }) => {
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  const result: Record<string, unknown> = {
    exportiert_am: new Date().toISOString(),
    hinweis: "Export aus StudyPie. Die hochgeladenen Originaldateien sind nicht enthalten – sie lassen sich in der App je Unterlage öffnen.",
    konto: { id: user.id, email: user.email, erstellt_am: user.created_at },
    profil: profile,
  };

  for (const table of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
      const { data, error } = await supabase
        .from(table.name)
        .select(table.columns)
        .order(table.order, { ascending: true })
        .range(from, from + PAGE_SIZE - 1);
      if (error || !data) break;
      rows.push(...data);
      if (data.length < PAGE_SIZE) break;
    }
    result[table.name] = rows;
  }

  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(result, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="studypie-export-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
