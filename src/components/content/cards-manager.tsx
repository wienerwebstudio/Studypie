"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { Pause, Pencil, Play, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/input";
import { deleteFlashcardsAction, saveFlashcardAction, setFlashcardSuspendedAction } from "@/lib/actions/content";
import { CARD_TYPE_LABELS, CARD_TYPES, type CardType, type Flashcard } from "@/lib/types";
import { truncate } from "@/lib/utils";

export const CARD_TYPE_HINTS: Record<CardType, { front: string; back: string }> = {
  basic: { front: "Frage", back: "Antwort" },
  term_definition: { front: "Fachbegriff", back: "Definition" },
  theory_author: { front: "Theorie / Modell", back: "Vertreter:in + Kernaussage" },
  comparison: { front: "Vergleiche A und B hinsichtlich …", back: "Gegenüberstellung" },
  vignette: { front: "Fallvignette + „Welches Konzept passt?“", back: "Konzept + Begründung" },
};

export function cardStateLabel(card: Pick<Flashcard, "state" | "suspended">): { text: string; variant: "muted" | "warning" | "success" | "default" } {
  if (card.suspended) return { text: "Pausiert", variant: "muted" };
  if (card.state === 0) return { text: "Neu", variant: "default" };
  if (card.state === 2) return { text: "Gelernt", variant: "success" };
  return { text: "Am Lernen", variant: "warning" };
}

interface EditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subjectId: string;
  card: Flashcard | null;
  documentId?: string | null;
  onSaved?: (card: Flashcard) => void;
}

export function CardEditor({ open, onOpenChange, subjectId, card, documentId = null, onSaved }: EditorProps) {
  const router = useRouter();
  const formId = useId();
  const [pending, startTransition] = useTransition();
  const [type, setType] = useState<CardType>(card?.card_type ?? "basic");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const hints = CARD_TYPE_HINTS[type];

  const submit = (formData: FormData, keepOpen: boolean) => {
    startTransition(async () => {
      const page = String(formData.get("source_page") ?? "").trim();
      const result = await saveFlashcardAction(
        subjectId,
        card?.id ?? null,
        {
          card_type: type,
          front: formData.get("front"),
          back: formData.get("back"),
          explanation: formData.get("explanation"),
          source_page: page ? Number(page) : null,
          source_label: card?.source_label ?? null,
        },
        documentId,
      );
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Gespeichert");
      onSaved?.(result.data);
      router.refresh();
      if (keepOpen) {
        (document.getElementById(formId) as HTMLFormElement | null)?.reset();
        (document.getElementById(`${formId}-front`) as HTMLTextAreaElement | null)?.focus();
        setErrors({});
      } else {
        onOpenChange(false);
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{card ? "Karte bearbeiten" : "Neue Karte"}</DialogTitle>
          <DialogDescription>Markdown ist erlaubt (z. B. **fett**, Aufzählungen mit -).</DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
            submit(new FormData(event.currentTarget), submitter?.value === "more");
          }}
          className="flex flex-col gap-4"
        >
          <div>
            <Label htmlFor={`${formId}-type`}>Kartentyp</Label>
            <Select id={`${formId}-type`} value={type} onChange={(event) => setType(event.target.value as CardType)}>
              {CARD_TYPES.map((item) => (
                <option key={item} value={item}>
                  {CARD_TYPE_LABELS[item]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor={`${formId}-front`}>Vorderseite</Label>
            <Textarea id={`${formId}-front`} name="front" required rows={3} maxLength={4000} defaultValue={card?.front} placeholder={hints.front} aria-invalid={errors.front ? true : undefined} autoFocus />
            <FieldError>{errors.front}</FieldError>
          </div>
          <div>
            <Label htmlFor={`${formId}-back`}>Rückseite</Label>
            <Textarea id={`${formId}-back`} name="back" required rows={4} maxLength={6000} defaultValue={card?.back} placeholder={hints.back} aria-invalid={errors.back ? true : undefined} />
            <FieldError>{errors.back}</FieldError>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_7rem]">
            <div>
              <Label htmlFor={`${formId}-explanation`}>Merkhilfe (optional)</Label>
              <Input id={`${formId}-explanation`} name="explanation" maxLength={4000} defaultValue={card?.explanation ?? ""} />
            </div>
            <div>
              <Label htmlFor={`${formId}-page`}>Seite</Label>
              <Input id={`${formId}-page`} name="source_page" type="number" inputMode="numeric" min={1} defaultValue={card?.source_page ?? ""} />
            </div>
          </div>
        </form>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
            Abbrechen
          </Button>
          {!card ? (
            <Button type="submit" form={formId} name="intent" value="more" variant="outline" disabled={pending}>
              Speichern & nächste
            </Button>
          ) : null}
          <Button type="submit" form={formId} name="intent" value="save" loading={pending}>
            Speichern
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const PAGE_SIZE = 40;

export function CardsManager({
  subjectId,
  cards,
  documents,
  initialDocument,
}: {
  subjectId: string;
  cards: Flashcard[];
  documents: Array<{ id: string; title: string }>;
  initialDocument: string | null;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [type, setType] = useState<CardType | "all">("all");
  const [documentFilter, setDocumentFilter] = useState<string>(initialDocument ?? "all");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [editing, setEditing] = useState<Flashcard | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return cards.filter((card) => {
      if (type !== "all" && card.card_type !== type) return false;
      if (documentFilter === "none" && card.document_id !== null) return false;
      if (documentFilter !== "all" && documentFilter !== "none" && card.document_id !== documentFilter) return false;
      if (needle && !`${card.front} ${card.back}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [cards, search, type, documentFilter]);

  const openEditor = (card: Flashcard | null) => {
    setEditing(card);
    setEditorKey((key) => key + 1);
    setEditorOpen(true);
  };

  const toggleSuspended = (card: Flashcard) => {
    startTransition(async () => {
      const result = await setFlashcardSuspendedAction(subjectId, card.id, !card.suspended);
      if (!result.ok) toast.error(result.error);
      else toast.success(result.message ?? "Gespeichert");
      router.refresh();
    });
  };

  const newButton = (
    <Button onClick={() => openEditor(null)}>
      <Plus aria-hidden="true" />
      Neue Karte
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      {cards.length === 0 ? (
        <EmptyState title="Noch keine Karteikarten" action={newButton}>
          Lass Pie Karten aus deinen Unterlagen erzeugen (Tab „Unterlagen“) – oder schreib deine eigenen.
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setLimit(PAGE_SIZE);
                }}
                placeholder="Karten durchsuchen"
                aria-label="Karten durchsuchen"
                className="pl-10"
              />
            </div>
            <Select value={type} onChange={(event) => setType(event.target.value as CardType | "all")} aria-label="Kartentyp filtern" className="w-auto min-w-40">
              <option value="all">Alle Typen</option>
              {CARD_TYPES.map((item) => (
                <option key={item} value={item}>
                  {CARD_TYPE_LABELS[item]}
                </option>
              ))}
            </Select>
            {documents.length > 0 ? (
              <Select value={documentFilter} onChange={(event) => setDocumentFilter(event.target.value)} aria-label="Nach Unterlage filtern" className="w-auto min-w-40 max-w-56">
                <option value="all">Alle Unterlagen</option>
                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {truncate(doc.title, 40)}
                  </option>
                ))}
                <option value="none">Ohne Unterlage</option>
              </Select>
            ) : null}
            {newButton}
          </div>

          <p className="text-sm text-muted-foreground" aria-live="polite">
            {filtered.length === cards.length ? `${cards.length} Karten` : `${filtered.length} von ${cards.length} Karten`}
          </p>

          {filtered.length === 0 ? (
            <p className="rounded-2xl border-2 border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              Keine Karte passt zu deiner Suche.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {filtered.slice(0, limit).map((card) => {
                const state = cardStateLabel(card);
                return (
                  <li key={card.id} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="whitespace-pre-wrap font-heading font-bold leading-snug">{truncate(card.front, 260)}</p>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{truncate(card.back, 320)}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <Badge>{CARD_TYPE_LABELS[card.card_type]}</Badge>
                          <Badge variant={state.variant}>{state.text}</Badge>
                          {card.source_label ? <Badge variant="outline">{truncate(card.source_label, 44)}</Badge> : null}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col gap-0.5 sm:flex-row">
                        <Button variant="ghost" size="icon-sm" aria-label="Karte bearbeiten" onClick={() => openEditor(card)}>
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={card.suspended ? "Karte wieder aktivieren" : "Karte pausieren"}
                          title={card.suspended ? "Wieder aktivieren" : "Pausieren (wird nicht mehr abgefragt)"}
                          onClick={() => toggleSuspended(card)}
                        >
                          {card.suspended ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
                        </Button>
                        <ConfirmDialog
                          trigger={
                            <Button variant="ghost" size="icon-sm" aria-label="Karte löschen">
                              <Trash2 aria-hidden="true" />
                            </Button>
                          }
                          title="Karte löschen?"
                          description="Die Karte und ihr Lernfortschritt werden unwiderruflich gelöscht."
                          action={() => deleteFlashcardsAction(subjectId, [card.id])}
                          onDone={() => router.refresh()}
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {filtered.length > limit ? (
            <Button variant="secondary" onClick={() => setLimit((value) => value + PAGE_SIZE)} className="self-center">
              Mehr anzeigen ({filtered.length - limit} weitere)
            </Button>
          ) : null}
        </>
      )}

      <CardEditor key={editorKey} open={editorOpen} onOpenChange={setEditorOpen} subjectId={subjectId} card={editing} />
    </div>
  );
}
