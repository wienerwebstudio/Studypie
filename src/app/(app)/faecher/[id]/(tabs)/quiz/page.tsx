import Link from "next/link";
import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import { QuestionsManager } from "@/components/content/questions-manager";
import { QuizStartPanel } from "@/components/learn/quiz-start-panel";
import { Badge } from "@/components/ui/badge";
import { getDocuments, getSubject } from "@/lib/data";
import { formatDateTime } from "@/lib/dates";
import { percent } from "@/lib/quiz";
import { createSupabaseServerClient, requireProfile } from "@/lib/supabase/server";
import type { QuizAttempt, QuizQuestion } from "@/lib/types";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Quiz" };

const MODE_LABELS = { quiz: "Quiz", exam: "Probeklausur", retry: "Fehler wiederholt" } as const;

export default async function QuizPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ unterlage?: string }>;
}) {
  const [{ id }, query, { profile }] = await Promise.all([params, searchParams, requireProfile()]);
  const subject = await getSubject(id);
  const supabase = await createSupabaseServerClient();
  const [{ data }, documents, attemptsResult] = await Promise.all([
    supabase.from("quiz_questions").select("*").eq("subject_id", subject.id).order("created_at", { ascending: false }).limit(3000),
    getDocuments(subject.id),
    supabase.from("quiz_attempts").select("*").eq("subject_id", subject.id).order("started_at", { ascending: false }).limit(6),
  ]);
  const questions = (data ?? []) as QuizQuestion[];
  const attempts = (attemptsResult.data ?? []) as QuizAttempt[];
  const weakCount = questions.filter((q) => q.times_answered > 0 && q.times_correct < q.times_answered).length;
  const perDocument = new Map<string, number>();
  for (const question of questions) {
    if (question.document_id) perDocument.set(question.document_id, (perDocument.get(question.document_id) ?? 0) + 1);
  }
  const base = `/faecher/${subject.id}`;

  return (
    <div className="flex flex-col gap-7">
      <QuizStartPanel
        subjectId={subject.id}
        questionCount={questions.length}
        weakCount={weakCount}
        documents={documents.filter((doc) => perDocument.has(doc.id)).map((doc) => ({ id: doc.id, title: doc.title, questions: perDocument.get(doc.id) ?? 0 }))}
      />

      {attempts.length > 0 ? (
        <section aria-labelledby="attempts-heading">
          <h2 id="attempts-heading" className="mb-2 text-lg">
            Letzte Durchgänge
          </h2>
          <ul className="flex flex-col gap-1.5">
            {attempts.map((attempt) => {
              const open = !attempt.finished_at;
              const href = open
                ? attempt.mode === "exam"
                  ? `${base}/klausur/schreiben/${attempt.id}`
                  : `${base}/quiz/spielen/${attempt.id}`
                : `${base}/quiz/ergebnis/${attempt.id}`;
              const pct = percent(attempt.correct_count, attempt.total_count);
              return (
                <li key={attempt.id}>
                  <Link href={href} className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-soft hover:border-input">
                    <span className="min-w-0 flex-1">
                      <span className="block font-heading font-bold">{MODE_LABELS[attempt.mode]}</span>
                      <span className="block text-xs text-muted-foreground">{formatDateTime(attempt.started_at, profile.timezone)}</span>
                    </span>
                    {open ? (
                      <Badge variant="warning">Fortsetzen</Badge>
                    ) : (
                      <Badge variant={pct >= 75 ? "success" : pct >= 50 ? "default" : "danger"}>
                        {attempt.correct_count}/{attempt.total_count} · {pct} %
                      </Badge>
                    )}
                    <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <QuestionsManager
        subjectId={subject.id}
        questions={questions}
        documents={documents.map((doc) => ({ id: doc.id, title: doc.title }))}
        initialDocument={query.unterlage && isUuid(query.unterlage) ? query.unterlage : null}
      />
    </div>
  );
}
