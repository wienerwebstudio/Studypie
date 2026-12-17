"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { BookOpenText, ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Markdown } from "@/components/markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError, Input, Label, Textarea } from "@/components/ui/input";
import { deleteSummaryAction, saveSummaryAction } from "@/lib/actions/content";
import { formatSource } from "@/lib/extract/chunk";
import type { DocumentKind, Summary } from "@/lib/types";
import { cn } from "@/lib/utils";

function SummaryEditor({
  open,
  onOpenChange,
  subjectId,
  documentId,
  summary,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subjectId: string;
  documentId: string | null;
  summary: Summary | null;
}) {
  const router = useRouter();
  const formId = useId();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (formData: FormData) => {
    startTransition(async () => {
      const result = await saveSummaryAction(subjectId, documentId, summary?.id ?? null, {
        title: formData.get("title"),
        content: formData.get("content"),
      });
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Gespeichert");
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{summary ? "Zusammenfassung bearbeiten" : "Eigene Zusammenfassung"}</DialogTitle>
          <DialogDescription>Du kannst Markdown verwenden: ## Überschrift, - Aufzählung, **fett**.</DialogDescription>
        </DialogHeader>
        <form id={formId} action={submit} className="flex flex-col gap-4">
          <div>
            <Label htmlFor={`${formId}-title`}>Titel</Label>
            <Input id={`${formId}-title`} name="title" required maxLength={200} defaultValue={summary?.title} aria-invalid={errors.title ? true : undefined} />
            <FieldError>{errors.title}</FieldError>
          </div>
          <div>
            <Label htmlFor={`${formId}-content`}>Inhalt</Label>
            <Textarea id={`${formId}-content`} name="content" required rows={14} defaultValue={summary?.content} className="font-mono text-sm" aria-invalid={errors.content ? true : undefined} />
            <FieldError>{errors.content}</FieldError>
          </div>
        </form>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
            Abbrechen
          </Button>
          <Button type="submit" form={formId} loading={pending}>
            Speichern
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SummaryList({
  subjectId,
  documentId,
  kind,
  summaries,
}: {
  subjectId: string;
  documentId: string | null;
  kind: DocumentKind;
  summaries: Summary[];
}) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(summaries[0]?.id ?? null);
  const [editing, setEditing] = useState<Summary | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  const openEditor = (summary: Summary | null) => {
    setEditing(summary);
    setEditorOpen(true);
  };

  return (
    <section aria-labelledby="summaries-heading">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="summaries-heading" className="flex items-center gap-2 text-lg">
          <BookOpenText className="size-5 text-primary dark:text-pie-pink" aria-hidden="true" />
          Zusammenfassungen
        </h2>
        <Button variant="secondary" size="sm" onClick={() => openEditor(null)}>
          <Plus aria-hidden="true" />
          Eigene
        </Button>
      </div>

      {summaries.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          Noch keine Zusammenfassung. Lass Pie eine schreiben oder leg selbst eine an.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {summaries.map((summary) => {
            const open = openId === summary.id;
            const where = formatSource(kind, summary.page_from, summary.page_to);
            return (
              <li key={summary.id} className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : summary.id)}
                  aria-expanded={open}
                  className="flex w-full items-center gap-2 px-4 py-3 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-heading font-bold">{summary.title}</span>
                    <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      {where ? <span>{where}</span> : null}
                      {summary.origin === "manual" ? <Badge variant="muted">selbst geschrieben</Badge> : null}
                    </span>
                  </span>
                  <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden="true" />
                </button>
                {open ? (
                  <div className="border-t border-border px-4 pb-4 pt-3">
                    <Markdown className="text-[0.95rem]">{summary.content}</Markdown>
                    {summary.key_terms.length > 0 ? (
                      <div className="mt-4">
                        <h3 className="mb-2 text-sm">Wichtige Begriffe</h3>
                        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {summary.key_terms.map((item) => (
                            <div key={item.term} className="rounded-xl bg-muted px-3 py-2">
                              <dt className="font-heading text-sm font-bold">{item.term}</dt>
                              <dd className="text-sm text-muted-foreground">{item.definition}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    ) : null}
                    <div className="mt-4 flex gap-2">
                      <Button variant="secondary" size="sm" onClick={() => openEditor(summary)}>
                        <Pencil aria-hidden="true" />
                        Bearbeiten
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button variant="ghost" size="sm">
                            <Trash2 aria-hidden="true" />
                            Löschen
                          </Button>
                        }
                        title="Zusammenfassung löschen?"
                        description={`„${summary.title}“ wird unwiderruflich gelöscht.`}
                        action={() => deleteSummaryAction(subjectId, summary.id)}
                        onDone={() => router.refresh()}
                      />
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <SummaryEditor
        key={`${editing?.id ?? "new"}-${editorOpen}`}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        subjectId={subjectId}
        documentId={documentId}
        summary={editing}
      />
    </section>
  );
}
