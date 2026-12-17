import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getDocument } from "@/lib/data";
import { formatSource } from "@/lib/extract/chunk";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Chunk } from "@/lib/types";

export const metadata: Metadata = { title: "Erkannter Text" };

const PAGE_SIZE = 40;

export default async function DocumentTextPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; docId: string }>;
  searchParams: Promise<{ seite?: string }>;
}) {
  const [{ id, docId }, query] = await Promise.all([params, searchParams]);
  const document = await getDocument(docId);
  if (document.subject_id !== id) notFound();
  const page = Math.max(1, Number.parseInt(query.seite ?? "1", 10) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("chunks")
    .select("id, chunk_index, page_from, page_to, heading, content")
    .eq("document_id", document.id)
    .order("chunk_index", { ascending: true })
    .range(offset, offset + PAGE_SIZE - 1);
  const chunks = (data ?? []) as Array<Pick<Chunk, "id" | "chunk_index" | "page_from" | "page_to" | "heading" | "content">>;
  const totalPages = Math.max(1, Math.ceil(document.chunk_count / PAGE_SIZE));
  const base = `/faecher/${id}/unterlagen/${document.id}`;

  return (
    <div>
      <Link href={base} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {document.title}
      </Link>
      <h2 className="text-xl">Erkannter Text</h2>
      <p className="mb-4 mt-1 text-sm text-muted-foreground">
        So hat Pie die Unterlage gelesen – aufgeteilt in {document.chunk_count} Abschnitte. Darauf beruhen Suche, Chat und alles
        erzeugte Lernmaterial.
      </p>
      <ol className="flex flex-col gap-2">
        {chunks.map((chunk) => (
          <li key={chunk.id} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
            <p className="mb-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
              <span className="rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground">
                {formatSource(document.kind, chunk.page_from, chunk.page_to, chunk.chunk_index)}
              </span>
              {chunk.heading ? <span className="truncate">{chunk.heading}</span> : null}
            </p>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{chunk.content}</p>
          </li>
        ))}
      </ol>
      {totalPages > 1 ? (
        <nav aria-label="Blättern" className="mt-4 flex items-center justify-between gap-2">
          {page > 1 ? (
            <Button asChild variant="secondary" size="sm">
              <Link href={`${base}/text?seite=${page - 1}`}>Zurück</Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            {page} / {totalPages}
          </span>
          {page < totalPages ? (
            <Button asChild variant="secondary" size="sm">
              <Link href={`${base}/text?seite=${page + 1}`}>Weiter</Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
