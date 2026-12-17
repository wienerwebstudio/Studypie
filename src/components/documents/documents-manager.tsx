"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, FileImage, FileText, Presentation, RefreshCw, Trash2, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { deleteDocumentAction } from "@/app/(app)/faecher/actions";
import { celebrate } from "@/components/celebration";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ACCEPT_ATTRIBUTE, detectKind, isProcessing, KIND_LABELS, MAX_FILE_BYTES, STATUS_LABELS } from "@/lib/documents";
import { describeError, reprocessDocument, STAGE_LABELS, uploadAndProcess, type PipelineProgress } from "@/lib/extract/pipeline";
import type { DocumentKind, StudyDocument } from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";

interface QueueItem {
  key: string;
  name: string;
  size: number;
  kind: DocumentKind;
  documentId?: string;
  state: "waiting" | "running" | "done" | "error";
  progress: PipelineProgress;
  error?: string;
  file?: File;
  controller?: AbortController;
}

const INITIAL_PROGRESS: PipelineProgress = { stage: "creating", percent: 0, detail: "" };

function KindIcon({ kind, className }: { kind: DocumentKind; className?: string }) {
  if (kind === "image") return <FileImage className={className} aria-hidden="true" />;
  if (kind === "pptx") return <Presentation className={className} aria-hidden="true" />;
  return <FileText className={className} aria-hidden="true" />;
}

export function DocumentsManager({ subjectId, documents }: { subjectId: string; documents: StudyDocument[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const runningRef = useRef(false);
  const queueRef = useRef<QueueItem[]>([]);
  const keyCounter = useRef(0);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  const patch = useCallback((key: string, update: Partial<QueueItem>) => {
    setQueue((items) => items.map((item) => (item.key === key ? { ...item, ...update } : item)));
  }, []);

  /** Arbeitet die Warteschlange nacheinander ab (eine Datei zur Zeit – schont Speicher am Handy). */
  const pump = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    try {
      for (;;) {
        const next = queueRef.current.find((item) => item.state === "waiting");
        if (!next) break;
        const controller = new AbortController();
        patch(next.key, { state: "running", controller, progress: INITIAL_PROGRESS, error: undefined });
        queueRef.current = queueRef.current.map((item) => (item.key === next.key ? { ...item, state: "running" } : item));
        const hooks = {
          signal: controller.signal,
          onProgress: (progress: PipelineProgress) => patch(next.key, { progress }),
          onDocument: (document: StudyDocument) => patch(next.key, { documentId: document.id }),
        };
        try {
          if (next.file) {
            await uploadAndProcess(next.file, subjectId, hooks);
          } else {
            const existing = documents.find((doc) => doc.id === next.documentId);
            if (!existing) throw new Error("Diese Unterlage gibt es nicht mehr.");
            await reprocessDocument(existing, hooks);
          }
          patch(next.key, { state: "done", file: undefined });
          toast.success(`„${next.name}“ ist bereit`, { description: "Jetzt kannst du Lernmaterial daraus erzeugen." });
          celebrate("hearts");
        } catch (error) {
          const aborted = error instanceof DOMException && error.name === "AbortError";
          patch(next.key, { state: "error", error: aborted ? "Abgebrochen." : describeError(error) });
          if (!aborted) toast.error(`„${next.name}“ konnte nicht verarbeitet werden`, { description: describeError(error) });
        }
        router.refresh();
      }
    } finally {
      runningRef.current = false;
    }
  }, [documents, patch, router, subjectId]);

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const accepted: QueueItem[] = [];
      for (const file of Array.from(files)) {
        const detected = detectKind(file.name);
        if (!detected) {
          toast.error(`„${file.name}“ wird nicht unterstützt`, { description: "Erlaubt: PDF, Word (.docx), PowerPoint (.pptx), Bilder, Text." });
          continue;
        }
        if (file.size > MAX_FILE_BYTES) {
          toast.error(`„${file.name}“ ist zu groß`, { description: `Maximal ${formatBytes(MAX_FILE_BYTES)} pro Datei.` });
          continue;
        }
        if (file.size === 0) {
          toast.error(`„${file.name}“ ist leer`);
          continue;
        }
        keyCounter.current += 1;
        accepted.push({
          key: `${file.name}-${file.size}-${file.lastModified}-${keyCounter.current}`,
          name: file.name,
          size: file.size,
          kind: detected.kind,
          state: "waiting",
          progress: INITIAL_PROGRESS,
          file,
        });
      }
      if (accepted.length === 0) return;
      queueRef.current = [...queueRef.current, ...accepted];
      setQueue((items) => [...items, ...accepted]);
      void pump();
    },
    [pump],
  );

  const retryExisting = (document: StudyDocument) => {
    keyCounter.current += 1;
    const item: QueueItem = {
      key: `retry-${document.id}-${keyCounter.current}`,
      name: document.file_name,
      size: document.size_bytes,
      kind: document.kind,
      documentId: document.id,
      state: "waiting",
      progress: INITIAL_PROGRESS,
    };
    queueRef.current = [...queueRef.current, item];
    setQueue((items) => [...items, item]);
    void pump();
  };

  const retryItem = (item: QueueItem) => {
    if (!item.file && !item.documentId) return;
    const update: Partial<QueueItem> = { state: "waiting", error: undefined, progress: INITIAL_PROGRESS };
    // Wurde die Datei schon hochgeladen, reicht es, sie neu zu verarbeiten.
    if (item.documentId && documents.some((doc) => doc.id === item.documentId && doc.storage_path)) update.file = undefined;
    queueRef.current = queueRef.current.map((entry) => (entry.key === item.key ? { ...entry, ...update } : entry));
    patch(item.key, update);
    void pump();
  };

  const dismiss = (key: string) => {
    queueRef.current = queueRef.current.filter((item) => item.key !== key);
    setQueue((items) => items.filter((item) => item.key !== key));
  };

  // Warnung, wenn während der Verarbeitung die Seite verlassen wird.
  const busy = queue.some((item) => item.state === "running" || item.state === "waiting");
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const activeDocumentIds = new Set(queue.filter((item) => item.state !== "done").map((item) => item.documentId).filter(Boolean));
  const visibleQueue = queue.filter((item) => item.state !== "done");

  return (
    <div className="flex flex-col gap-5">
      {/* ── Upload-Fläche ── */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (event.dataTransfer.files.length > 0) addFiles(event.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center rounded-3xl border-2 border-dashed px-5 py-8 text-center transition-colors",
          dragging ? "border-primary bg-secondary" : "border-input bg-card/70",
        )}
      >
        <span className="grid size-14 place-items-center rounded-2xl bg-secondary text-secondary-foreground" aria-hidden="true">
          <UploadCloud className="size-7" />
        </span>
        <h2 className="mt-3 text-lg">Unterlagen hochladen</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          PDF, Word, PowerPoint oder Fotos deiner Mitschrift – einfach hierher ziehen oder auswählen. Gescannte Seiten liest Pie
          automatisch per Texterkennung.
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT_ATTRIBUTE}
          className="sr-only"
          aria-label="Dateien auswählen"
          onChange={(event) => {
            if (event.target.files) addFiles(event.target.files);
            event.target.value = "";
          }}
        />
        <Button className="mt-4" onClick={() => inputRef.current?.click()}>
          Dateien auswählen
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">Bis {formatBytes(MAX_FILE_BYTES)} pro Datei · bitte keine echten Patient:innendaten</p>
      </div>

      {/* ── Laufende Uploads ── */}
      {visibleQueue.length > 0 ? (
        <ul className="flex flex-col gap-2" aria-label="Laufende Uploads">
          {visibleQueue.map((item) => (
            <li key={item.key} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
              <div className="flex items-center gap-3">
                <KindIcon kind={item.kind} className="size-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-heading text-sm font-bold">{item.name}</p>
                  <p className="text-xs text-muted-foreground" aria-live="polite">
                    {item.state === "waiting"
                      ? "Wartet …"
                      : item.state === "error"
                        ? item.error
                        : `${STAGE_LABELS[item.progress.stage]}${item.progress.detail ? ` · ${item.progress.detail}` : ""}`}
                  </p>
                </div>
                {item.state === "running" ? (
                  <Button variant="ghost" size="icon-sm" aria-label="Abbrechen" onClick={() => item.controller?.abort()}>
                    <X aria-hidden="true" />
                  </Button>
                ) : null}
                {item.state === "error" ? (
                  <>
                    <Button variant="secondary" size="sm" onClick={() => retryItem(item)}>
                      <RefreshCw aria-hidden="true" />
                      Nochmal
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Ausblenden" onClick={() => dismiss(item.key)}>
                      <X aria-hidden="true" />
                    </Button>
                  </>
                ) : null}
                {item.state === "waiting" ? (
                  <Button variant="ghost" size="icon-sm" aria-label="Aus der Warteschlange entfernen" onClick={() => dismiss(item.key)}>
                    <X aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
              {item.state === "running" ? (
                <Progress value={item.progress.percent} label={`Fortschritt ${item.name}`} className="mt-3" />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {/* ── Liste ── */}
      {documents.length === 0 && visibleQueue.length === 0 ? (
        <EmptyState mood="thinking" title="Noch keine Unterlagen">
          Sobald du etwas hochlädst, erscheint es hier – mit Status und allem, was Pie daraus gemacht hat.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Unterlagen">
          {documents.map((document) => {
            const inQueue = activeDocumentIds.has(document.id);
            const stuck = isProcessing(document.status) && !inQueue;
            return (
              <li key={document.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 pl-4 shadow-soft">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground" aria-hidden="true">
                  <KindIcon kind={document.kind} className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  {document.status === "ready" ? (
                    <Link href={`/faecher/${subjectId}/unterlagen/${document.id}`} className="block truncate font-heading font-bold hover:underline">
                      {document.title}
                    </Link>
                  ) : (
                    <p className="truncate font-heading font-bold">{document.title}</p>
                  )}
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    <span>{KIND_LABELS[document.kind]}</span>
                    <span>{formatBytes(document.size_bytes)}</span>
                    {document.page_count ? <span>{document.page_count} {document.kind === "pptx" ? "Folien" : "Seiten"}</span> : null}
                    {document.status === "ready" ? <span>{document.chunk_count} Abschnitte</span> : null}
                    {document.ocr_pages > 0 ? <span>{document.ocr_pages}× Texterkennung</span> : null}
                  </p>
                  {document.status === "failed" && document.error ? (
                    <p className="mt-0.5 text-xs font-medium text-destructive">{document.error}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {document.status === "ready" ? (
                    <Badge variant="success">
                      <CheckCircle2 aria-hidden="true" />
                      <span className="hidden sm:inline">Bereit</span>
                    </Badge>
                  ) : document.status === "failed" ? (
                    <Badge variant="danger">
                      <AlertTriangle aria-hidden="true" />
                      <span className="hidden sm:inline">Fehler</span>
                    </Badge>
                  ) : (
                    <Badge variant="warning">{inQueue ? "Läuft …" : STATUS_LABELS[document.status]}</Badge>
                  )}
                  {(document.status === "failed" || stuck) && document.storage_path ? (
                    <Button variant="ghost" size="icon-sm" aria-label="Erneut verarbeiten" title="Erneut verarbeiten" onClick={() => retryExisting(document)}>
                      <RefreshCw aria-hidden="true" />
                    </Button>
                  ) : null}
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={`„${document.title}“ löschen`}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    }
                    title="Unterlage löschen?"
                    description={
                      <>
                        „{document.title}“ wird samt Datei, Abschnitten und Zusammenfassungen gelöscht. Karteikarten und Quizfragen,
                        die daraus entstanden sind, bleiben erhalten.
                      </>
                    }
                    action={() => deleteDocumentAction(document.id)}
                    onDone={() => router.refresh()}
                  />
                  {document.status === "ready" ? (
                    <Link
                      href={`/faecher/${subjectId}/unterlagen/${document.id}`}
                      aria-label={`„${document.title}“ öffnen`}
                      className="grid size-9 place-items-center rounded-xl text-muted-foreground hover:bg-muted"
                    >
                      <ChevronRight className="size-5" aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
