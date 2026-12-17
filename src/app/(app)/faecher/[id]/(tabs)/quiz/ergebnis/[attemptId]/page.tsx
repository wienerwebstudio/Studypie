import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { CelebrateOnce } from "@/components/learn/celebrate-once";
import { QuestionText } from "@/components/learn/question-view";
import { ActionButton } from "@/components/learn/retry-button";
import { PieMascot } from "@/components/mascot/pie-mascot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { startRetryAction } from "@/lib/actions/quiz";
import { loadAttempt } from "@/lib/attempts";
import { getSubject } from "@/lib/data";
import { formatDateTime } from "@/lib/dates";
import { correctAnswerText, givenAnswerText, gradeFor, percent, scoreMessage } from "@/lib/quiz";
import { createSupabaseServerClient, requireProfile } from "@/lib/supabase/server";
import { QUESTION_TYPE_LABELS } from "@/lib/types";
import { cn, formatDuration } from "@/lib/utils";

export const metadata: Metadata = { title: "Auswertung" };

const MODE_LABELS = { quiz: "Quiz", exam: "Probeklausur", retry: "Fehler wiederholen" } as const;

export default async function AttemptResultPage({ params }: { params: Promise<{ id: string; attemptId: string }> }) {
  const { id, attemptId } = await params;
  const [{ profile }, subject] = await Promise.all([requireProfile(), getSubject(id)]);
  const supabase = await createSupabaseServerClient();
  const { attempt, questions, answers } = await loadAttempt(supabase, subject.id, attemptId);
  const base = `/faecher/${subject.id}`;

  if (!attempt.finished_at) {
    redirect(attempt.mode === "exam" ? `${base}/klausur/schreiben/${attempt.id}` : `${base}/quiz/spielen/${attempt.id}`);
  }

  const total = attempt.total_count;
  const correct = attempt.correct_count;
  const pct = percent(correct, total);
  const message = scoreMessage(pct);
  const grade = gradeFor(pct);
  const wrongCount = [...answers.values()].filter((answer) => !answer.is_correct).length;
  const reviewed = questions.filter((question) => answers.has(question.id));
  const retry = startRetryAction.bind(null, subject.id, attempt.id);

  return (
    <div className="flex flex-col gap-5">
      <CelebrateOnce kind={pct >= 75 ? "confetti" : "hearts"} />
      <Link href={`${base}/quiz`} className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Zurück zum Quiz
      </Link>

      <Card className="overflow-hidden">
        <CardContent className="flex flex-col items-center gap-4 p-6 text-center sm:flex-row sm:text-left">
          <PieMascot mood={message.mood} size={120} animated />
          <div className="flex-1">
            <p className="text-sm font-semibold text-muted-foreground">
              {MODE_LABELS[attempt.mode]} · {formatDateTime(attempt.finished_at, profile.timezone)}
            </p>
            <h2 className="mt-1 text-3xl">
              {correct} von {total} richtig <span className="text-primary dark:text-pie-pink">({pct} %)</span>
            </h2>
            <p className="mt-1 text-muted-foreground">{message.text}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              {attempt.mode === "exam" ? (
                <Badge variant={grade.grade <= 4 ? "success" : "danger"} className="px-3 py-1 text-sm">
                  Note {grade.grade} – {grade.label}
                </Badge>
              ) : null}
              {attempt.duration_seconds != null ? (
                <Badge variant="muted" className="px-3 py-1 text-sm">
                  ⏱ {formatDuration(attempt.duration_seconds)} Min.
                  {attempt.time_limit_seconds ? ` von ${Math.round(attempt.time_limit_seconds / 60)}` : ""}
                </Badge>
              ) : null}
            </div>
          </div>
        </CardContent>
        <div className="flex flex-wrap gap-2 border-t border-border bg-muted/50 p-4">
          {wrongCount > 0 ? (
            <ActionButton action={retry}>
              <RotateCcw aria-hidden="true" />
              {wrongCount === 1 ? "Den Fehler wiederholen" : `${wrongCount} Fehler wiederholen`}
            </ActionButton>
          ) : null}
          <Button asChild variant="secondary">
            <Link href={`${base}/quiz`}>Neues Quiz</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href={`${base}/chat`}>Pie dazu fragen</Link>
          </Button>
        </div>
      </Card>

      {attempt.mode === "exam" ? (
        <p className="-mt-2 text-xs text-muted-foreground">Die Note ist eine grobe Orientierung (ab 50 % bestanden) – kein offizieller Notenschlüssel.</p>
      ) : null}

      <section aria-labelledby="review-heading">
        <h2 id="review-heading" className="mb-3 text-lg">
          Alle Fragen im Überblick
        </h2>
        <ol className="flex flex-col gap-3">
          {reviewed.map((question, index) => {
            const answer = answers.get(question.id);
            const ok = answer?.is_correct ?? false;
            return (
              <li key={question.id} className={cn("rounded-2xl border-2 bg-card p-4 shadow-soft", ok ? "border-success/40" : "border-destructive/40")}>
                <div className="mb-2 flex items-center gap-2">
                  {ok ? <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="Richtig" /> : <XCircle className="size-5 shrink-0 text-destructive" aria-label="Falsch" />}
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Frage {index + 1} · {QUESTION_TYPE_LABELS[question.question_type]}
                  </span>
                </div>
                <QuestionText question={question} className="!text-base" />
                <dl className="mt-3 grid gap-1 text-sm">
                  <div className="flex gap-2">
                    <dt className="w-28 shrink-0 font-semibold text-muted-foreground">Deine Antwort</dt>
                    <dd className={ok ? "text-success" : "text-destructive"}>{givenAnswerText(question, answer?.given ?? null)}</dd>
                  </div>
                  {!ok ? (
                    <div className="flex gap-2">
                      <dt className="w-28 shrink-0 font-semibold text-muted-foreground">Richtig ist</dt>
                      <dd className="font-semibold text-success">{correctAnswerText(question)}</dd>
                    </div>
                  ) : null}
                </dl>
                {question.explanation ? <p className="mt-2 rounded-xl bg-muted px-3 py-2 text-sm leading-relaxed">{question.explanation}</p> : null}
                {question.source_label ? <p className="mt-1.5 text-xs text-muted-foreground">Quelle: {question.source_label}</p> : null}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
