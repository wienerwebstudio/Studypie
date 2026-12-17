"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { CheckCircle2, CircleDashed, Sparkles, XCircle } from "lucide-react";
import { toast } from "sonner";
import { celebrate } from "@/components/celebration";
import { PieMascot } from "@/components/mascot/pie-mascot";
import { Alert } from "@/components/ui/alert";
import { Button, Spinner } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { ApiError } from "@/lib/extract/browser";
import { chaptersOf, countsForSegment, filterByPages, planSegments, type ChunkMeta, type Density } from "@/lib/segments";
import { postStream } from "@/lib/stream-client";
import { CARD_TYPE_LABELS, CARD_TYPES, QUESTION_TYPE_LABELS, QUESTION_TYPES, type CardType, type DocumentKind, type QuestionType } from "@/lib/types";
import { cn } from "@/lib/utils";

type StepTask = "summary" | "flashcards" | "quiz" | "overview";

interface Step {
  key: string;
  task: StepTask;
  label: string;
  body: Record<string, unknown>;
  state: "pending" | "running" | "done" | "error";
  created?: number;
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full border-2 px-3 py-1 text-sm font-semibold transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:border-input",
      )}
    >
      {children}
    </button>
  );
}

export function GeneratePanel({
  documentId,
  kind,
  chunks,
  hasMaterial,
}: {
  documentId: string;
  kind: DocumentKind;
  chunks: ChunkMeta[];
  hasMaterial: boolean;
}) {
  const router = useRouter();
  const chapters = useMemo(() => chaptersOf(chunks), [chunks]);
  const pages = useMemo(() => chunks.flatMap((c) => [c.page_from, c.page_to]).filter((p): p is number => p != null), [chunks]);
  const hasPages = pages.length > 0;
  const minPage = hasPages ? Math.min(...pages) : 1;
  const maxPage = hasPages ? Math.max(...pages) : 1;
  const unit = kind === "pptx" ? "Folie" : "Seite";

  const [scope, setScope] = useState<"all" | "chapter" | "pages">("all");
  const [chapterIndex, setChapterIndex] = useState(0);
  const [pageFrom, setPageFrom] = useState(String(minPage));
  const [pageTo, setPageTo] = useState(String(maxPage));
  const [wantSummary, setWantSummary] = useState(true);
  const [wantCards, setWantCards] = useState(true);
  const [wantQuiz, setWantQuiz] = useState(true);
  const [cardTypes, setCardTypes] = useState<CardType[]>([...CARD_TYPES]);
  const [questionTypes, setQuestionTypes] = useState<QuestionType[]>([...QUESTION_TYPES]);
  const [density, setDensity] = useState<Density>("normal");

  const [steps, setSteps] = useState<Step[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const controller = useRef<AbortController | null>(null);

  const selectedChunks = useMemo(() => {
    if (scope === "chapter") {
      const chapter = chapters[chapterIndex];
      return chapter ? chunks.filter((c) => c.chunk_index >= chapter.from && c.chunk_index <= chapter.to) : [];
    }
    if (scope === "pages") {
      const from = Number.parseInt(pageFrom, 10);
      const to = Number.parseInt(pageTo, 10);
      if (!Number.isFinite(from) || !Number.isFinite(to) || from > to) return [];
      return filterByPages(chunks, from, to);
    }
    return chunks;
  }, [scope, chapters, chapterIndex, chunks, pageFrom, pageTo]);

  const segments = useMemo(() => planSegments(selectedChunks, kind), [selectedChunks, kind]);

  const plannedSteps = useMemo<Step[]>(() => {
    const list: Step[] = [];
    const multi = segments.length > 1;
    segments.forEach((segment, index) => {
      const counts = countsForSegment(segment.tokens, density);
      const base = { documentId, chunkFrom: segment.from, chunkTo: segment.to, partLabel: multi ? segment.label : undefined };
      const suffix = multi ? ` · ${segment.label}` : "";
      if (wantSummary) list.push({ key: `s-${index}`, task: "summary", label: `Zusammenfassung${suffix}`, body: { ...base, task: "summary" }, state: "pending" });
      if (wantCards && cardTypes.length > 0) {
        list.push({
          key: `c-${index}`,
          task: "flashcards",
          label: `Karteikarten${suffix}`,
          body: { ...base, task: "flashcards", count: counts.cards, types: cardTypes },
          state: "pending",
        });
      }
      if (wantQuiz && questionTypes.length > 0) {
        list.push({
          key: `q-${index}`,
          task: "quiz",
          label: `Quizfragen${suffix}`,
          body: { ...base, task: "quiz", count: counts.questions, types: questionTypes },
          state: "pending",
        });
      }
    });
    if (wantSummary && multi) {
      list.push({ key: "overview", task: "overview", label: "Gesamtüberblick", body: { documentId, task: "overview" }, state: "pending" });
    }
    return list;
  }, [segments, density, documentId, wantSummary, wantCards, wantQuiz, cardTypes, questionTypes]);

  const toggle = <T,>(list: T[], value: T): T[] => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);

  const start = async () => {
    if (plannedSteps.length === 0) return;
    const abort = new AbortController();
    controller.current = abort;
    const work = plannedSteps.map((step) => ({ ...step }));
    setSteps(work);
    setRunning(true);
    setError(null);
    setFinished(false);

    const totals: Record<StepTask, number> = { summary: 0, flashcards: 0, quiz: 0, overview: 0 };
    const summaryIds: string[] = [];
    const update = (key: string, patch: Partial<Step>) => setSteps((list) => list.map((step) => (step.key === key ? { ...step, ...patch } : step)));

    try {
      for (const step of work) {
        if (abort.signal.aborted) break;
        if (step.task === "overview") {
          if (summaryIds.length < 2) {
            update(step.key, { state: "done", created: 0 });
            continue;
          }
          step.body = { ...step.body, summaryIds };
        }
        update(step.key, { state: "running" });
        let created = 0;
        try {
          await postStream(
            "/api/generate",
            step.body,
            (event) => {
              if (event.t === "done") {
                created = Number(event.created ?? 0);
                if (step.task === "summary" && typeof event.summaryId === "string") summaryIds.push(event.summaryId);
              }
            },
            abort.signal,
          );
        } catch (stepError) {
          update(step.key, { state: "error" });
          throw stepError;
        }
        totals[step.task] += created;
        update(step.key, { state: "done", created });
      }
      if (!abort.signal.aborted) {
        const parts = [
          totals.flashcards > 0 ? `${totals.flashcards} Karteikarten` : null,
          totals.quiz > 0 ? `${totals.quiz} Quizfragen` : null,
          totals.summary + totals.overview > 0 ? `${totals.summary + totals.overview} Zusammenfassung${totals.summary + totals.overview === 1 ? "" : "en"}` : null,
        ].filter(Boolean);
        toast.success("Fertig – stark! 💗", { description: parts.length > 0 ? `${parts.join(", ")} erstellt.` : undefined });
        celebrate("confetti");
        setFinished(true);
      }
    } catch (runError) {
      const aborted = runError instanceof DOMException && runError.name === "AbortError";
      if (!aborted) {
        const message = runError instanceof ApiError ? runError.message : "Da ist etwas schiefgegangen. Bitte versuch es noch einmal.";
        setError(message);
        toast.error("Erzeugen unterbrochen", { description: message });
      }
    } finally {
      setRunning(false);
      controller.current = null;
      router.refresh();
    }
  };

  const doneCount = steps.filter((step) => step.state === "done").length;
  const nothingSelected = plannedSteps.length === 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-5 text-primary dark:text-pie-pink" aria-hidden="true" />
          Lernmaterial erzeugen
        </CardTitle>
        <CardDescription>
          {hasMaterial
            ? "Pie kann weiteres Material ergänzen – vorhandene Karten und Fragen werden nicht doppelt angelegt."
            : "Pie liest die Unterlage und macht daraus Zusammenfassung, Karteikarten und Quizfragen – immer mit Seitenangabe."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {running || steps.length > 0 ? (
          <div>
            <div className="flex items-center gap-3">
              <PieMascot mood={running ? "thinking" : error ? "sad" : "proud"} size={64} animated={running} />
              <div className="min-w-0 flex-1">
                <p className="font-heading font-bold">
                  {running ? "Pie arbeitet …" : error ? "Unterbrochen" : "Alles fertig!"}
                </p>
                <p className="text-sm text-muted-foreground">
                  Schritt {Math.min(doneCount + (running ? 1 : 0), steps.length)} von {steps.length}
                  {running ? " · du kannst die Seite offen lassen und zuschauen" : ""}
                </p>
                <Progress value={doneCount} max={Math.max(1, steps.length)} label="Fortschritt" className="mt-2" />
              </div>
            </div>
            <ul className="mt-4 flex flex-col gap-1.5" aria-live="polite">
              {steps.map((step) => (
                <li key={step.key} className="flex items-center gap-2 text-sm">
                  {step.state === "done" ? (
                    <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
                  ) : step.state === "running" ? (
                    <Spinner className="size-4 shrink-0 text-primary dark:text-pie-pink" />
                  ) : step.state === "error" ? (
                    <XCircle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
                  ) : (
                    <CircleDashed className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                  <span className={cn("flex-1", step.state === "pending" && "text-muted-foreground")}>{step.label}</span>
                  {step.state === "done" && step.created && step.task !== "summary" && step.task !== "overview" ? (
                    <span className="text-xs text-muted-foreground">+{step.created}</span>
                  ) : null}
                </li>
              ))}
            </ul>
            {error ? (
              <Alert variant="error" className="mt-4">
                {error} Was schon fertig war, bleibt gespeichert.
              </Alert>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2">
              {running ? (
                <Button variant="secondary" onClick={() => controller.current?.abort()}>
                  Abbrechen
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSteps([]);
                    setError(null);
                    setFinished(false);
                  }}
                >
                  {finished ? "Noch mehr erzeugen" : "Zurück zu den Einstellungen"}
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
            <fieldset>
              <legend className="mb-2 font-heading text-sm font-bold">Woraus?</legend>
              <div className="flex flex-wrap gap-2">
                <Chip active={scope === "all"} onClick={() => setScope("all")}>
                  Ganze Unterlage
                </Chip>
                {chapters.length > 1 ? (
                  <Chip active={scope === "chapter"} onClick={() => setScope("chapter")}>
                    Ein Kapitel
                  </Chip>
                ) : null}
                {hasPages && maxPage > minPage ? (
                  <Chip active={scope === "pages"} onClick={() => setScope("pages")}>
                    {unit}n von–bis
                  </Chip>
                ) : null}
              </div>
              {scope === "chapter" ? (
                <div className="mt-3">
                  <Label htmlFor="gen-chapter" className="sr-only">
                    Kapitel
                  </Label>
                  <Select id="gen-chapter" value={chapterIndex} onChange={(event) => setChapterIndex(Number(event.target.value))}>
                    {chapters.map((chapter, index) => (
                      <option key={`${chapter.heading}-${chapter.from}`} value={index}>
                        {chapter.heading}
                        {chapter.pageFrom != null ? ` (${unit === "Folie" ? "Folie" : "S."} ${chapter.pageFrom}${chapter.pageTo && chapter.pageTo !== chapter.pageFrom ? `–${chapter.pageTo}` : ""})` : ""}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}
              {scope === "pages" ? (
                <div className="mt-3 grid max-w-xs grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="gen-from">Von {unit}</Label>
                    <Input id="gen-from" type="number" inputMode="numeric" min={minPage} max={maxPage} value={pageFrom} onChange={(e) => setPageFrom(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="gen-to">Bis {unit}</Label>
                    <Input id="gen-to" type="number" inputMode="numeric" min={minPage} max={maxPage} value={pageTo} onChange={(e) => setPageTo(e.target.value)} />
                  </div>
                </div>
              ) : null}
            </fieldset>

            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="gen-summary" className="mb-0 flex-1">
                  Zusammenfassung
                  <span className="block text-xs font-normal text-muted-foreground">Mit den wichtigsten Fachbegriffen</span>
                </Label>
                <Switch id="gen-summary" checked={wantSummary} onCheckedChange={setWantSummary} />
              </div>

              <div>
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="gen-cards" className="mb-0 flex-1">
                    Karteikarten
                    <span className="block text-xs font-normal text-muted-foreground">Für die tägliche Wiederholung</span>
                  </Label>
                  <Switch id="gen-cards" checked={wantCards} onCheckedChange={setWantCards} />
                </div>
                {wantCards ? (
                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Kartentypen">
                    {CARD_TYPES.map((type) => (
                      <Chip key={type} active={cardTypes.includes(type)} onClick={() => setCardTypes((list) => toggle(list, type))}>
                        {CARD_TYPE_LABELS[type]}
                      </Chip>
                    ))}
                  </div>
                ) : null}
              </div>

              <div>
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="gen-quiz" className="mb-0 flex-1">
                    Quizfragen
                    <span className="block text-xs font-normal text-muted-foreground">Mit Erklärung und Quelle</span>
                  </Label>
                  <Switch id="gen-quiz" checked={wantQuiz} onCheckedChange={setWantQuiz} />
                </div>
                {wantQuiz ? (
                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Fragetypen">
                    {QUESTION_TYPES.map((type) => (
                      <Chip key={type} active={questionTypes.includes(type)} onClick={() => setQuestionTypes((list) => toggle(list, type))}>
                        {QUESTION_TYPE_LABELS[type]}
                      </Chip>
                    ))}
                  </div>
                ) : null}
              </div>

              {wantCards || wantQuiz ? (
                <div className="max-w-xs">
                  <Label htmlFor="gen-density">Wie viel?</Label>
                  <Select id="gen-density" value={density} onChange={(event) => setDensity(event.target.value as Density)}>
                    <option value="few">Wenig – nur das Wichtigste</option>
                    <option value="normal">Normal</option>
                    <option value="many">Viel – sehr gründlich</option>
                  </Select>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={start} disabled={nothingSelected}>
                <Sparkles aria-hidden="true" />
                Jetzt erzeugen
              </Button>
              <p className="text-sm text-muted-foreground">
                {selectedChunks.length === 0
                  ? "In diesem Bereich gibt es keinen Text."
                  : nothingSelected
                    ? "Wähle mindestens eine Sache aus."
                    : `${plannedSteps.length} ${plannedSteps.length === 1 ? "Schritt" : "Schritte"} · dauert etwa ${Math.max(1, Math.round((plannedSteps.length * 25) / 60))} Min.`}
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
