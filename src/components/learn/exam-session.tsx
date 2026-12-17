"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, Flag } from "lucide-react";
import { toast } from "sonner";
import { QuestionText, QuestionView } from "@/components/learn/question-view";
import { PieMascot } from "@/components/mascot/pie-mascot";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, postJson } from "@/lib/extract/browser";
import { remainingSeconds } from "@/lib/quiz";
import { QUESTION_TYPE_LABELS, type GivenAnswer, type QuizQuestion } from "@/lib/types";
import { cn, formatDuration } from "@/lib/utils";

interface ExamSessionProps {
  subjectId: string;
  attemptId: string;
  title: string;
  questions: QuizQuestion[];
  startedAt: string;
  timeLimitSeconds: number;
  initialAnswers: Record<string, GivenAnswer>;
}

function isAnswered(value: GivenAnswer | undefined): boolean {
  return value !== undefined && value !== null && value !== "";
}

export function ExamSession({ subjectId, attemptId, title, questions, startedAt, timeLimitSeconds, initialAnswers }: ExamSessionProps) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, GivenAnswer>>(initialAnswers);
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [remaining, setRemaining] = useState<number | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const pending = useRef<Map<string, GivenAnswer>>(new Map());
  const finished = useRef(false);

  const question = questions[index];
  const answeredCount = questions.filter((q) => isAnswered(answers[q.id])).length;

  const save = useCallback(
    async (questionId: string, given: GivenAnswer) => {
      pending.current.delete(questionId);
      try {
        await postJson("/api/quiz/answer", { attemptId, questionId, given: given === "" ? null : given });
      } catch (error) {
        if (error instanceof ApiError && (error.code === "time_up" || error.code === "finished")) return;
        toast.error("Antwort nicht gespeichert", { description: error instanceof ApiError ? error.message : "Bitte prüf deine Verbindung." });
      }
    },
    [attemptId],
  );

  const setAnswer = (questionId: string, value: GivenAnswer, debounce: boolean) => {
    setAnswers((current) => ({ ...current, [questionId]: value }));
    const existing = timers.current.get(questionId);
    if (existing) clearTimeout(existing);
    pending.current.set(questionId, value);
    if (debounce) {
      timers.current.set(
        questionId,
        setTimeout(() => void save(questionId, value), 700),
      );
    } else {
      void save(questionId, value);
    }
  };

  const finish = useCallback(async () => {
    if (finished.current) return;
    finished.current = true;
    setFinishing(true);
    setConfirmOpen(false);
    // Noch nicht gesendete Eingaben (Lückentext) zuerst speichern.
    for (const timer of timers.current.values()) clearTimeout(timer);
    await Promise.all([...pending.current.entries()].map(([questionId, given]) => save(questionId, given)));
    try {
      await postJson("/api/quiz/finish", { attemptId });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Die Auswertung konnte nicht gespeichert werden.");
    }
    router.replace(`/faecher/${subjectId}/quiz/ergebnis/${attemptId}?neu=1`);
  }, [attemptId, router, save, subjectId]);

  // Countdown – orientiert sich an der Startzeit auf dem Server, übersteht also ein Neuladen.
  useEffect(() => {
    const tick = () => {
      const left = remainingSeconds(startedAt, timeLimitSeconds);
      setRemaining(left);
      if (left !== null && left <= 0) void finish();
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [finish, startedAt, timeLimitSeconds]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!finished.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  if (!question || finishing) {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center" role="status">
        <PieMascot mood="thinking" size={110} animated />
        <p className="mt-3 font-heading font-bold text-muted-foreground">Pie wertet deine Klausur aus …</p>
      </div>
    );
  }

  const low = remaining !== null && remaining <= 60;
  const open = questions.length - answeredCount;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-2.75rem)] max-w-2xl flex-col lg:min-h-[calc(100dvh-4.5rem)]">
      <header className="sticky top-0 z-10 -mx-4 flex items-center gap-3 bg-background/95 px-4 pb-3 pt-1 backdrop-blur lg:mx-0 lg:px-0">
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-sm font-bold">{title} · Probeklausur</p>
          <p className="text-xs text-muted-foreground">
            {answeredCount} von {questions.length} beantwortet
          </p>
        </div>
        <div
          role="timer"
          aria-live={low ? "assertive" : "off"}
          aria-label={remaining !== null ? `Noch ${formatDuration(remaining)} Minuten` : "Zeit"}
          className={cn(
            "flex items-center gap-1.5 rounded-full px-3 py-1.5 font-heading text-base font-bold tabular-nums",
            low ? "animate-pulse bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground",
          )}
        >
          <Clock className="size-4" aria-hidden="true" />
          {remaining !== null ? formatDuration(remaining) : "–:––"}
        </div>
        <Button size="sm" onClick={() => setConfirmOpen(true)}>
          Abgeben
        </Button>
      </header>

      <nav aria-label="Fragen" className="scrollbar-none -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
        {questions.map((item, itemIndex) => {
          const answered = isAnswered(answers[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setIndex(itemIndex)}
              aria-current={itemIndex === index ? "step" : undefined}
              aria-label={`Frage ${itemIndex + 1}${answered ? ", beantwortet" : ", offen"}${flagged.has(item.id) ? ", markiert" : ""}`}
              className={cn(
                "relative grid size-9 shrink-0 place-items-center rounded-xl border-2 font-heading text-sm font-bold transition-colors",
                itemIndex === index ? "border-primary" : "border-transparent",
                answered ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
              )}
            >
              {itemIndex + 1}
              {flagged.has(item.id) ? <span className="absolute -right-1 -top-1 size-3 rounded-full bg-[#f59e0b] ring-2 ring-background" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </nav>

      <div className="flex-1">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Frage {index + 1} · {QUESTION_TYPE_LABELS[question.question_type]}
          </p>
          <button
            type="button"
            onClick={() =>
              setFlagged((current) => {
                const nextSet = new Set(current);
                if (nextSet.has(question.id)) nextSet.delete(question.id);
                else nextSet.add(question.id);
                return nextSet;
              })
            }
            aria-pressed={flagged.has(question.id)}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
              flagged.has(question.id) ? "bg-warning-soft text-warning" : "text-muted-foreground hover:bg-muted",
            )}
          >
            <Flag className="size-3.5" aria-hidden="true" />
            {flagged.has(question.id) ? "Markiert" : "Später ansehen"}
          </button>
        </div>
        <QuestionText question={question} className="mb-5" />
        <QuestionView
          key={question.id}
          question={question}
          value={answers[question.id] ?? null}
          onChange={(value) => setAnswer(question.id, value, question.question_type === "cloze")}
          onSubmit={() => setIndex((value) => Math.min(questions.length - 1, value + 1))}
        />
      </div>

      <div className="pb-safe sticky bottom-0 flex gap-2 bg-background pt-4">
        <Button variant="secondary" className="flex-1" onClick={() => setIndex((value) => Math.max(0, value - 1))} disabled={index === 0}>
          <ChevronLeft aria-hidden="true" />
          Zurück
        </Button>
        {index < questions.length - 1 ? (
          <Button className="flex-1" onClick={() => setIndex((value) => value + 1)}>
            Weiter
            <ChevronRight aria-hidden="true" />
          </Button>
        ) : (
          <Button className="flex-1" onClick={() => setConfirmOpen(true)}>
            Abgeben
          </Button>
        )}
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Klausur abgeben?</DialogTitle>
            <DialogDescription>
              {open === 0
                ? "Du hast alle Fragen beantwortet. Nach dem Abgeben siehst du die Auswertung."
                : `${open} ${open === 1 ? "Frage ist" : "Fragen sind"} noch offen und ${open === 1 ? "zählt" : "zählen"} als falsch.`}
              {flagged.size > 0 ? ` ${flagged.size} hast du zum späteren Ansehen markiert.` : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              Weiterschreiben
            </Button>
            <Button onClick={() => void finish()}>Jetzt abgeben</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
