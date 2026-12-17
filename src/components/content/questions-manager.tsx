"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { Check, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";
import { deleteQuestionsAction, saveQuestionAction } from "@/lib/actions/content";
import { QUESTION_TYPE_LABELS, QUESTION_TYPES, type QuestionType, type QuizQuestion } from "@/lib/types";
import { cn, truncate } from "@/lib/utils";

const DIFFICULTY_LABELS: Record<number, string> = { 1: "Leicht", 2: "Mittel", 3: "Schwer" };

export function correctAnswerText(question: QuizQuestion): string {
  if (question.question_type === "multiple_choice") return question.options[question.correct_index ?? 0] ?? "";
  if (question.question_type === "true_false") return question.correct_bool ? "Richtig" : "Falsch";
  return question.correct_text ?? "";
}

function QuestionEditor({
  open,
  onOpenChange,
  subjectId,
  question,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subjectId: string;
  question: QuizQuestion | null;
}) {
  const router = useRouter();
  const formId = useId();
  const [pending, startTransition] = useTransition();
  const [type, setType] = useState<QuestionType>(question?.question_type ?? "multiple_choice");
  const [text, setText] = useState(question?.question ?? "");
  const [options, setOptions] = useState<string[]>(question?.question_type === "multiple_choice" && question.options.length >= 2 ? question.options : ["", "", "", ""]);
  const [correctIndex, setCorrectIndex] = useState(question?.correct_index ?? 0);
  const [correctBool, setCorrectBool] = useState(question?.correct_bool ?? true);
  const [correctText, setCorrectText] = useState(question?.correct_text ?? "");
  const [accepted, setAccepted] = useState((question?.accepted_answers ?? []).join(", "));
  const [explanation, setExplanation] = useState(question?.explanation ?? "");
  const [difficulty, setDifficulty] = useState(question?.difficulty ?? 2);
  const [page, setPage] = useState(question?.source_page ? String(question.source_page) : "");

  const submit = () => {
    const base = {
      question: text,
      explanation,
      difficulty,
      source_page: page.trim() ? Number(page) : null,
      source_label: question?.source_label ?? null,
    };
    let input: Record<string, unknown>;
    if (type === "multiple_choice") {
      const cleaned = options.map((option) => option.trim());
      const kept = cleaned.map((option, index) => ({ option, index })).filter((entry) => entry.option.length > 0);
      const newCorrect = kept.findIndex((entry) => entry.index === correctIndex);
      if (newCorrect === -1) {
        toast.error("Markiere eine ausgefüllte Antwort als richtig.");
        return;
      }
      input = { ...base, question_type: type, options: kept.map((entry) => entry.option), correct_index: newCorrect };
    } else if (type === "true_false") {
      input = { ...base, question_type: type, correct_bool: correctBool };
    } else {
      input = {
        ...base,
        question_type: type,
        correct_text: correctText,
        accepted_answers: accepted.split(",").map((value) => value.trim()).filter(Boolean),
      };
    }
    startTransition(async () => {
      const result = await saveQuestionAction(subjectId, question?.id ?? null, input);
      if (!result.ok) {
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
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{question ? "Frage bearbeiten" : "Neue Quizfrage"}</DialogTitle>
          <DialogDescription>Schreib deine eigene Prüfungsfrage – mit Erklärung lernt es sich besser.</DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          className="flex flex-col gap-4"
        >
          <div>
            <Label htmlFor={`${formId}-type`}>Fragetyp</Label>
            <Select id={`${formId}-type`} value={type} onChange={(event) => setType(event.target.value as QuestionType)}>
              {QUESTION_TYPES.map((item) => (
                <option key={item} value={item}>
                  {QUESTION_TYPE_LABELS[item]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor={`${formId}-question`}>{type === "true_false" ? "Aussage" : type === "cloze" ? "Satz mit Lücke" : "Frage"}</Label>
            <Textarea
              id={`${formId}-question`}
              required
              rows={3}
              maxLength={4000}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={type === "cloze" ? "Die Bindungstheorie wurde von ____ begründet." : undefined}
              autoFocus
            />
            {type === "cloze" ? <FieldHint>Markiere die Lücke mit ____ (vier Unterstrichen).</FieldHint> : null}
          </div>

          {type === "multiple_choice" ? (
            <fieldset>
              <legend className="mb-1.5 font-heading text-sm font-bold">Antwortmöglichkeiten</legend>
              <div className="flex flex-col gap-2">
                {options.map((option, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCorrectIndex(index)}
                      aria-pressed={correctIndex === index}
                      aria-label={`Antwort ${index + 1} als richtig markieren`}
                      title="Als richtige Antwort markieren"
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-full border-2 transition-colors",
                        correctIndex === index ? "border-success bg-success-soft text-success" : "border-input text-transparent hover:border-success",
                      )}
                    >
                      <Check className="size-4" aria-hidden="true" />
                    </button>
                    <Input
                      value={option}
                      maxLength={600}
                      onChange={(event) => setOptions((list) => list.map((item, i) => (i === index ? event.target.value : item)))}
                      placeholder={`Antwort ${index + 1}`}
                      aria-label={`Antwort ${index + 1}`}
                    />
                    {options.length > 2 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Antwort ${index + 1} entfernen`}
                        onClick={() => {
                          setOptions((list) => list.filter((_, i) => i !== index));
                          setCorrectIndex((current) => (current === index ? 0 : current > index ? current - 1 : current));
                        }}
                      >
                        <X aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
              {options.length < 6 ? (
                <Button type="button" variant="ghost" size="sm" className="mt-1" onClick={() => setOptions((list) => [...list, ""])}>
                  <Plus aria-hidden="true" />
                  Antwort hinzufügen
                </Button>
              ) : null}
              <FieldHint>Der grüne Haken markiert die richtige Antwort.</FieldHint>
            </fieldset>
          ) : null}

          {type === "true_false" ? (
            <fieldset>
              <legend className="mb-1.5 font-heading text-sm font-bold">Die Aussage ist …</legend>
              <div className="grid grid-cols-2 gap-2">
                {[true, false].map((value) => (
                  <button
                    key={String(value)}
                    type="button"
                    onClick={() => setCorrectBool(value)}
                    aria-pressed={correctBool === value}
                    className={cn(
                      "rounded-2xl border-2 px-4 py-2.5 font-heading font-bold transition-colors",
                      correctBool === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-input",
                    )}
                  >
                    {value ? "Richtig" : "Falsch"}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          {type === "cloze" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor={`${formId}-correct`}>Lösung</Label>
                <Input id={`${formId}-correct`} required maxLength={300} value={correctText} onChange={(event) => setCorrectText(event.target.value)} placeholder="John Bowlby" />
              </div>
              <div>
                <Label htmlFor={`${formId}-accepted`}>Auch richtig (optional)</Label>
                <Input id={`${formId}-accepted`} value={accepted} onChange={(event) => setAccepted(event.target.value)} placeholder="Bowlby, J. Bowlby" />
                <FieldHint>Mit Komma trennen.</FieldHint>
              </div>
            </div>
          ) : null}

          <div>
            <Label htmlFor={`${formId}-explanation`}>Erklärung</Label>
            <Textarea id={`${formId}-explanation`} rows={2} maxLength={4000} value={explanation} onChange={(event) => setExplanation(event.target.value)} placeholder="Warum ist das die richtige Antwort?" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor={`${formId}-difficulty`}>Schwierigkeit</Label>
              <Select id={`${formId}-difficulty`} value={difficulty} onChange={(event) => setDifficulty(Number(event.target.value))}>
                <option value={1}>Leicht</option>
                <option value={2}>Mittel</option>
                <option value={3}>Schwer</option>
              </Select>
            </div>
            <div>
              <Label htmlFor={`${formId}-page`}>Seite (optional)</Label>
              <Input id={`${formId}-page`} type="number" inputMode="numeric" min={1} value={page} onChange={(event) => setPage(event.target.value)} />
            </div>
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

const PAGE_SIZE = 30;

export function QuestionsManager({
  subjectId,
  questions,
  documents,
  initialDocument,
}: {
  subjectId: string;
  questions: QuizQuestion[];
  documents: Array<{ id: string; title: string }>;
  initialDocument: string | null;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [type, setType] = useState<QuestionType | "all">("all");
  const [documentFilter, setDocumentFilter] = useState<string>(initialDocument ?? "all");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [editing, setEditing] = useState<QuizQuestion | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorKey, setEditorKey] = useState(0);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return questions.filter((question) => {
      if (type !== "all" && question.question_type !== type) return false;
      if (documentFilter === "none" && question.document_id !== null) return false;
      if (documentFilter !== "all" && documentFilter !== "none" && question.document_id !== documentFilter) return false;
      if (needle && !question.question.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [questions, search, type, documentFilter]);

  const openEditor = (question: QuizQuestion | null) => {
    setEditing(question);
    setEditorKey((key) => key + 1);
    setEditorOpen(true);
  };

  return (
    <section aria-labelledby="questions-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="questions-heading" className="text-lg">
          Fragenpool <span className="text-muted-foreground">({questions.length})</span>
        </h2>
        <Button variant="secondary" onClick={() => openEditor(null)}>
          <Plus aria-hidden="true" />
          Neue Frage
        </Button>
      </div>

      {questions.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Noch keine Quizfragen. Lass Pie welche aus deinen Unterlagen erzeugen oder leg selbst eine an.
        </p>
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
                placeholder="Fragen durchsuchen"
                aria-label="Fragen durchsuchen"
                className="pl-10"
              />
            </div>
            <Select value={type} onChange={(event) => setType(event.target.value as QuestionType | "all")} aria-label="Fragetyp filtern" className="w-auto min-w-40">
              <option value="all">Alle Typen</option>
              {QUESTION_TYPES.map((item) => (
                <option key={item} value={item}>
                  {QUESTION_TYPE_LABELS[item]}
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
          </div>

          {filtered.length === 0 ? (
            <p className="rounded-2xl border-2 border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              Keine Frage passt zu deiner Suche.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {filtered.slice(0, limit).map((question) => (
                <li key={question.id} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="whitespace-pre-wrap font-heading font-bold leading-snug">{truncate(question.question, 300)}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        <span className="font-semibold text-success">Lösung:</span> {truncate(correctAnswerText(question), 160)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <Badge>{QUESTION_TYPE_LABELS[question.question_type]}</Badge>
                        <Badge variant="muted">{DIFFICULTY_LABELS[question.difficulty] ?? "Mittel"}</Badge>
                        {question.times_answered > 0 ? (
                          <Badge variant={question.times_correct / question.times_answered >= 0.7 ? "success" : "warning"}>
                            {question.times_correct}/{question.times_answered} richtig
                          </Badge>
                        ) : null}
                        {question.source_label ? <Badge variant="outline">{truncate(question.source_label, 44)}</Badge> : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col gap-0.5 sm:flex-row">
                      <Button variant="ghost" size="icon-sm" aria-label="Frage bearbeiten" onClick={() => openEditor(question)}>
                        <Pencil aria-hidden="true" />
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label="Frage löschen">
                            <Trash2 aria-hidden="true" />
                          </Button>
                        }
                        title="Frage löschen?"
                        description="Die Frage wird unwiderruflich gelöscht."
                        action={() => deleteQuestionsAction(subjectId, [question.id])}
                        onDone={() => router.refresh()}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {filtered.length > limit ? (
            <Button variant="secondary" onClick={() => setLimit((value) => value + PAGE_SIZE)} className="self-center">
              Mehr anzeigen ({filtered.length - limit} weitere)
            </Button>
          ) : null}
        </>
      )}

      <QuestionEditor key={editorKey} open={editorOpen} onOpenChange={setEditorOpen} subjectId={subjectId} question={editing} />
    </section>
  );
}
