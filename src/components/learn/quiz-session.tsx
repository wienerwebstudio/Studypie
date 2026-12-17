"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { QuestionText, QuestionView } from "@/components/learn/question-view";
import { PieMascot } from "@/components/mascot/pie-mascot";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ApiError, postJson } from "@/lib/extract/browser";
import { checkAnswer, matchCloze } from "@/lib/quiz";
import { QUESTION_TYPE_LABELS, type GivenAnswer, type QuizQuestion } from "@/lib/types";
import { cn } from "@/lib/utils";

interface QuizSessionProps {
  subjectId: string;
  attemptId: string;
  title: string;
  questions: QuizQuestion[];
  /** Bereits beantwortete Fragen (Fortsetzen nach Unterbrechung). */
  answeredIds: string[];
  retry?: boolean;
}

const PRAISE = ["Genau! 💗", "Richtig – stark!", "Stimmt genau!", "Sehr gut!", "Jawohl! 🍒"];

export function QuizSession({ subjectId, attemptId, title, questions, answeredIds, retry = false }: QuizSessionProps) {
  const router = useRouter();
  const firstOpen = Math.max(0, questions.findIndex((question) => !answeredIds.includes(question.id)));
  const [index, setIndex] = useState(firstOpen);
  const [given, setGiven] = useState<GivenAnswer>(null);
  const [feedback, setFeedback] = useState<{ correct: boolean; typo: boolean } | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [finishing, setFinishing] = useState(false);

  const question = questions[index];
  const isLast = index >= questions.length - 1;
  const resultHref = `/faecher/${subjectId}/quiz/ergebnis/${attemptId}?neu=1`;

  const finish = useCallback(async () => {
    setFinishing(true);
    try {
      await postJson("/api/quiz/finish", { attemptId });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Die Auswertung konnte nicht gespeichert werden.");
    }
    router.replace(resultHref);
  }, [attemptId, resultHref, router]);

  const check = useCallback(
    (value: GivenAnswer) => {
      if (!question || feedback) return;
      if (value === null || value === "") return;
      const correct = checkAnswer(question, value);
      const typo =
        question.question_type === "cloze" && typeof value === "string" && matchCloze(value, question.correct_text ?? "", question.accepted_answers) === "typo";
      setGiven(value);
      setFeedback({ correct, typo });
      if (correct) setCorrectCount((count) => count + 1);
      void postJson("/api/quiz/answer", { attemptId, questionId: question.id, given: value }).catch((error: unknown) => {
        toast.error("Antwort nicht gespeichert", { description: error instanceof ApiError ? error.message : "Bitte prüf deine Verbindung." });
      });
    },
    [attemptId, feedback, question],
  );

  const next = useCallback(() => {
    if (!feedback) return;
    if (isLast) {
      void finish();
      return;
    }
    setIndex((value) => value + 1);
    setGiven(null);
    setFeedback(null);
  }, [feedback, finish, isLast]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!question || finishing) return;
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");
      if (feedback) {
        if (event.key === "Enter" || event.key === "ArrowRight" || (event.key === " " && !typing)) {
          event.preventDefault();
          next();
        }
        return;
      }
      if (typing) return;
      if (question.question_type === "multiple_choice") {
        const number = Number.parseInt(event.key, 10);
        if (number >= 1 && number <= question.options.length) check(number - 1);
      } else if (question.question_type === "true_false") {
        if (event.key.toLowerCase() === "r" || event.key === "1") check(true);
        if (event.key.toLowerCase() === "f" || event.key === "2") check(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [check, feedback, finishing, next, question]);

  if (!question || finishing) {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center" role="status">
        <PieMascot mood="thinking" size={110} animated />
        <p className="mt-3 font-heading font-bold text-muted-foreground">Pie wertet aus …</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-2.75rem)] max-w-2xl flex-col lg:min-h-[calc(100dvh-4.5rem)]">
      <header className="flex items-center gap-2 pb-4">
        <Button asChild variant="ghost" size="icon" aria-label="Quiz verlassen">
          <Link href={`/faecher/${subjectId}/quiz`}>
            <ArrowLeft aria-hidden="true" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-sm font-bold">
            {title} · {retry ? "Fehler wiederholen" : "Quiz"}
          </p>
          <Progress value={index + (feedback ? 1 : 0)} max={questions.length} label="Fortschritt im Quiz" className="mt-1 h-2" />
        </div>
        <span className="font-heading text-sm font-bold tabular-nums text-muted-foreground">
          {index + 1}/{questions.length}
        </span>
      </header>

      <div className="flex-1">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{QUESTION_TYPE_LABELS[question.question_type]}</p>
        <QuestionText question={question} className="mb-5" />
        <QuestionView
          key={question.id}
          question={question}
          value={given}
          onChange={(value) => {
            if (question.question_type === "cloze") setGiven(value);
            else check(value);
          }}
          onSubmit={() => check(given)}
          reveal={feedback !== null}
          autoFocus
        />

        {feedback ? (
          <div
            role="status"
            className={cn(
              "mt-5 animate-slide-up rounded-2xl border-2 p-4",
              feedback.correct ? "border-success bg-success-soft" : "border-destructive bg-danger-soft",
            )}
          >
            <p className={cn("flex items-center gap-2 font-heading text-lg font-bold", feedback.correct ? "text-success" : "text-destructive")}>
              {feedback.correct ? <CheckCircle2 className="size-5" aria-hidden="true" /> : <XCircle className="size-5" aria-hidden="true" />}
              {feedback.correct ? (feedback.typo ? "Richtig – achte nur auf die Schreibweise" : PRAISE[index % PRAISE.length]) : "Noch nicht ganz"}
            </p>
            {question.explanation ? <p className="mt-1.5 text-sm leading-relaxed text-foreground">{question.explanation}</p> : null}
            {question.source_label ? <p className="mt-1.5 text-xs text-muted-foreground">Quelle: {question.source_label}</p> : null}
          </div>
        ) : null}
      </div>

      <div className="pb-safe sticky bottom-0 bg-background pt-4">
        {feedback ? (
          <Button size="lg" className="w-full" onClick={next} autoFocus>
            {isLast ? "Auswertung ansehen" : "Weiter"}
            <ArrowRight aria-hidden="true" />
          </Button>
        ) : question.question_type === "cloze" ? (
          <Button size="lg" className="w-full" onClick={() => check(given)} disabled={typeof given !== "string" || given.trim() === ""}>
            Prüfen
          </Button>
        ) : (
          <p className="py-3 text-center text-sm text-muted-foreground">Tippe auf deine Antwort</p>
        )}
        <p className="mt-2 text-center text-xs text-muted-foreground">{correctCount} richtig bisher</p>
      </div>
    </div>
  );
}
