import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildRetrievalQuery,
  describeDocuments,
  FULL_CONTEXT_CHUNK_LIMIT,
  FULL_CONTEXT_TOKEN_LIMIT,
  numberSources,
  renderSources,
  RETRIEVAL_COUNT,
  spreadSample,
  type ContextChunk,
  type ContextDocument,
  type NumberedSource,
} from "@/lib/ai/chat-context";
import { embedTexts, toVectorLiteral } from "@/lib/ai/embeddings";
import { CHAT_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { logUsage } from "@/lib/ai/usage";
import type { Subject } from "@/lib/types";

export interface ChatContext {
  mode: "full" | "retrieval";
  /** System-Blöcke; der letzte trägt den Cache-Breakpoint. */
  system: Anthropic.Beta.BetaTextBlockParam[];
  sources: NumberedSource[];
  /** Quellen, die zur aktuellen Nachricht gehören (nur im Suchmodus – sonst stehen alle im System-Block). */
  messageSources: string;
  documents: ContextDocument[];
}

const CHUNK_COLUMNS = "id, document_id, chunk_index, page_from, page_to, heading, content";

async function loadDocuments(supabase: SupabaseClient, subjectId: string) {
  const { data } = await supabase
    .from("documents")
    .select("id, title, kind, page_count, char_count, chunk_count, created_at")
    .eq("subject_id", subjectId)
    .eq("status", "ready")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  return (data ?? []) as Array<ContextDocument & { char_count: number | null; chunk_count: number }>;
}

function sortByDocumentOrder(chunks: ContextChunk[], documents: ContextDocument[]): ContextChunk[] {
  const order = new Map(documents.map((doc, index) => [doc.id, index]));
  return [...chunks].sort(
    (a, b) => (order.get(a.document_id) ?? 0) - (order.get(b.document_id) ?? 0) || a.chunk_index - b.chunk_index,
  );
}

async function retrieve(
  supabase: SupabaseClient,
  subjectId: string,
  query: string,
  documents: ContextDocument[],
): Promise<ContextChunk[]> {
  let embedding: string | null = null;
  try {
    const embedded = await embedTexts([query], "query");
    if (embedded) {
      embedding = toVectorLiteral(embedded.embeddings[0] as number[]);
      await logUsage(supabase, {
        feature: "embedding",
        model: embedded.model,
        usage: { inputTokens: embedded.tokens, outputTokens: 0, cacheCreationTokens: 0, cacheReadTokens: 0 },
      });
    }
  } catch (error) {
    // Die Volltextsuche funktioniert auch ohne Embedding.
    console.error("[studypie] Embedding der Suchanfrage fehlgeschlagen:", error);
  }

  const { data, error } = await supabase.rpc("match_chunks", {
    p_subject_id: subjectId,
    p_query_text: query,
    p_query_embedding: embedding,
    p_match_count: RETRIEVAL_COUNT,
  });
  if (error) console.error("[studypie] Suche fehlgeschlagen:", error.message);
  let hits = ((data ?? []) as ContextChunk[]).map((row) => ({
    id: row.id,
    document_id: row.document_id,
    chunk_index: row.chunk_index,
    page_from: row.page_from,
    page_to: row.page_to,
    heading: row.heading,
    content: row.content,
  }));

  // Zu wenige Treffer (z. B. „Frag mich ab“ ohne Thema): mit einer gleichmäßigen Stichprobe auffüllen.
  if (hits.length < 4) {
    const { data: meta } = await supabase
      .from("chunks")
      .select("id, document_id, chunk_index")
      .eq("subject_id", subjectId)
      .order("document_id", { ascending: true })
      .order("chunk_index", { ascending: true })
      .limit(1000);
    const known = new Set(hits.map((hit) => hit.id));
    const candidates = ((meta ?? []) as Array<{ id: string }>).filter((row) => !known.has(row.id));
    const picked = spreadSample(candidates, RETRIEVAL_COUNT - hits.length).map((row) => row.id);
    if (picked.length > 0) {
      const { data: extra } = await supabase.from("chunks").select(CHUNK_COLUMNS).in("id", picked);
      hits = [...hits, ...((extra ?? []) as ContextChunk[])];
    }
  }
  return sortByDocumentOrder(hits, documents);
}

async function loadSummaryDigest(supabase: SupabaseClient, subjectId: string): Promise<string> {
  const { data } = await supabase
    .from("summaries")
    .select("title, content, created_at")
    .eq("subject_id", subjectId)
    .order("created_at", { ascending: true })
    .limit(40);
  const rows = (data ?? []) as Array<{ title: string; content: string }>;
  if (rows.length === 0) return "";
  // Überblicke zuerst; insgesamt gedeckelt, damit der Kontext schlank bleibt.
  const sorted = [...rows].sort((a, b) => Number(b.title.startsWith("Überblick")) - Number(a.title.startsWith("Überblick")));
  const parts: string[] = [];
  let budget = 24_000;
  for (const row of sorted) {
    const text = `### ${row.title}\n${row.content}`;
    if (text.length > budget) break;
    parts.push(text);
    budget -= text.length;
  }
  return parts.length > 0 ? `\n\nZusammenfassungen ihrer Unterlagen (zur Orientierung – zitierfähig sind nur die <quelle>-Blöcke):\n\n${parts.join("\n\n")}` : "";
}

/**
 * Baut den Kontext für eine Chat-Anfrage.
 *  - Kleines Fach: ALLE Abschnitte stehen im gecachten System-Block („full“).
 *  - Großes Fach: gecacht werden Unterlagenliste + Zusammenfassungen, die passenden
 *    Abschnitte kommen per hybrider Suche zur Nachricht dazu („retrieval“).
 */
export async function buildChatContext(
  supabase: SupabaseClient,
  subject: Pick<Subject, "id" | "name">,
  message: string,
  previousUserMessages: string[],
): Promise<ChatContext> {
  const docs = await loadDocuments(supabase, subject.id);
  const documents: ContextDocument[] = docs.map((doc) => ({ id: doc.id, title: doc.title, kind: doc.kind, page_count: doc.page_count }));
  const estimatedTokens = docs.reduce((sum, doc) => sum + Math.ceil((doc.char_count ?? 0) / 3.3), 0);
  const chunkCount = docs.reduce((sum, doc) => sum + (doc.chunk_count ?? 0), 0);
  const header = `<fach name=${JSON.stringify(subject.name)}>\nUnterlagen der Studentin in diesem Fach:\n${describeDocuments(documents)}\n</fach>`;

  if (chunkCount > 0 && estimatedTokens <= FULL_CONTEXT_TOKEN_LIMIT && chunkCount <= FULL_CONTEXT_CHUNK_LIMIT) {
    const { data } = await supabase
      .from("chunks")
      .select(CHUNK_COLUMNS)
      .eq("subject_id", subject.id)
      .limit(FULL_CONTEXT_CHUNK_LIMIT + 50);
    const chunks = sortByDocumentOrder((data ?? []) as ContextChunk[], documents);
    const sources = numberSources(chunks, documents);
    return {
      mode: "full",
      documents,
      sources,
      messageSources: "",
      system: [
        { type: "text", text: CHAT_SYSTEM_PROMPT },
        { type: "text", text: `${header}\n\n${renderSources(sources)}`, cache_control: { type: "ephemeral" } },
      ],
    };
  }

  const [chunks, digest] = await Promise.all([
    chunkCount > 0 ? retrieve(supabase, subject.id, buildRetrievalQuery(previousUserMessages, message), documents) : Promise.resolve([]),
    loadSummaryDigest(supabase, subject.id),
  ]);
  const sources = numberSources(chunks, documents);
  return {
    mode: "retrieval",
    documents,
    sources,
    messageSources: renderSources(sources),
    system: [
      { type: "text", text: CHAT_SYSTEM_PROMPT },
      { type: "text", text: `${header}${digest}`, cache_control: { type: "ephemeral" } },
    ],
  };
}
