import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, FileSearch, HelpCircle, Layers } from "lucide-react";
import { SummaryList } from "@/components/content/summary-list";
import { GeneratePanel } from "@/components/documents/generate-panel";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { getDocument } from "@/lib/data";
import { KIND_LABELS, STORAGE_BUCKET } from "@/lib/documents";
import type { ChunkMeta } from "@/lib/segments";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Summary } from "@/lib/types";
import { formatBytes } from "@/lib/utils";

type Params = Promise<{ id: string; docId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { docId } = await params;
  const document = await getDocument(docId);
  return { title: document.title };
}

export default async function DocumentPage({ params }: { params: Params }) {
  const { id, docId } = await params;
  const document = await getDocument(docId);
  if (document.subject_id !== id) notFound();
  const supabase = await createSupabaseServerClient();

  const [chunkResult, summaryResult, cardCount, questionCount, signed] = await Promise.all([
    supabase
      .from("chunks")
      .select("chunk_index, page_from, page_to, heading, token_estimate")
      .eq("document_id", document.id)
      .order("chunk_index", { ascending: true })
      .limit(5000),
    supabase.from("summaries").select("*").eq("document_id", document.id).order("created_at", { ascending: false }),
    supabase.from("flashcards").select("id", { count: "exact", head: true }).eq("document_id", document.id),
    supabase.from("quiz_questions").select("id", { count: "exact", head: true }).eq("document_id", document.id),
    document.storage_path
      ? supabase.storage.from(STORAGE_BUCKET).createSignedUrl(document.storage_path, 60 * 60)
      : Promise.resolve({ data: null }),
  ]);

  const chunks = (chunkResult.data ?? []) as ChunkMeta[];
  const summaries = (summaryResult.data ?? []) as Summary[];
  const cards = cardCount.count ?? 0;
  const questions = questionCount.count ?? 0;
  const base = `/faecher/${id}`;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link href={`${base}/unterlagen`} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Alle Unterlagen
        </Link>
        <h2 className="text-xl leading-tight sm:text-2xl">{document.title}</h2>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <Badge variant="muted">{KIND_LABELS[document.kind]}</Badge>
          <span>{formatBytes(document.size_bytes)}</span>
          {document.page_count ? <span>{document.page_count} {document.kind === "pptx" ? "Folien" : "Seiten"}</span> : null}
          <span>{document.chunk_count} Abschnitte</span>
          {document.ocr_pages > 0 ? <span>{document.ocr_pages}× Texterkennung</span> : null}
        </p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
          <Link href={`${base}/karten?unterlage=${document.id}`} className="inline-flex items-center gap-1.5 text-primary hover:underline dark:text-pink-300">
            <Layers className="size-4" aria-hidden="true" />
            {cards} Karten
          </Link>
          <Link href={`${base}/quiz?unterlage=${document.id}`} className="inline-flex items-center gap-1.5 text-primary hover:underline dark:text-pink-300">
            <HelpCircle className="size-4" aria-hidden="true" />
            {questions} Quizfragen
          </Link>
          <Link href={`${base}/unterlagen/${document.id}/text`} className="inline-flex items-center gap-1.5 text-primary hover:underline dark:text-pink-300">
            <FileSearch className="size-4" aria-hidden="true" />
            Erkannter Text
          </Link>
          {signed.data?.signedUrl ? (
            <a href={signed.data.signedUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-primary hover:underline dark:text-pink-300">
              <ExternalLink className="size-4" aria-hidden="true" />
              Original öffnen
            </a>
          ) : null}
        </div>
      </div>

      {document.status !== "ready" ? (
        <Alert variant="warning">Diese Unterlage ist noch nicht fertig verarbeitet. Geh zurück zur Liste, um den Status zu sehen.</Alert>
      ) : chunks.length === 0 ? (
        <Alert variant="warning">In dieser Unterlage wurde kein Text gefunden.</Alert>
      ) : (
        <GeneratePanel documentId={document.id} kind={document.kind} chunks={chunks} hasMaterial={cards + questions + summaries.length > 0} />
      )}

      <SummaryList subjectId={id} documentId={document.id} kind={document.kind} summaries={summaries} />
    </div>
  );
}
