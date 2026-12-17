import Link from "next/link";
import { CalendarDays, FileText, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { diffDays, formatDateShort } from "@/lib/dates";
import type { Subject, SubjectStats } from "@/lib/types";
import { pluralize } from "@/lib/utils";

export function examLabel(examDate: string | null, today: string): { text: string; urgent: boolean } | null {
  if (!examDate) return null;
  const days = diffDays(today, examDate);
  if (days < 0) return { text: `Prüfung war am ${formatDateShort(examDate)}`, urgent: false };
  if (days === 0) return { text: "Prüfung heute – du schaffst das! 💗", urgent: true };
  if (days === 1) return { text: "Prüfung morgen", urgent: true };
  return { text: `Prüfung in ${days} Tagen`, urgent: days <= 7 };
}

export function subjectProgress(stats: SubjectStats): number {
  if (stats.cards_total === 0) return 0;
  return Math.round((stats.cards_known / stats.cards_total) * 100);
}

export function SubjectCard({ subject, stats, today }: { subject: Subject; stats: SubjectStats; today: string }) {
  const exam = examLabel(subject.exam_date, today);
  const due = stats.cards_due + stats.cards_new;
  const progress = subjectProgress(stats);
  return (
    <Link
      href={`/faecher/${subject.id}`}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift"
    >
      <span aria-hidden="true" className="h-2 w-full" style={{ background: subject.color }} />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl"
            style={{ background: `${subject.color}26` }}
          >
            {subject.emoji}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-lg leading-tight">{subject.name}</h3>
            {exam ? (
              <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
                <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
                <span className={exam.urgent ? "font-semibold text-primary dark:text-pink-300" : undefined}>{exam.text}</span>
              </p>
            ) : (
              <p className="mt-0.5 text-sm text-muted-foreground">Kein Prüfungstermin</p>
            )}
          </div>
          {due > 0 ? <Badge variant="primary">{due} fällig</Badge> : null}
        </div>
        <div className="mt-auto">
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
            <span>Gelernt</span>
            <span className="font-semibold">{progress} %</span>
          </div>
          <Progress value={progress} label={`Fortschritt in ${subject.name}`} color={subject.color} />
          <div className="mt-2.5 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <FileText className="size-3.5" aria-hidden="true" />
              {pluralize(stats.documents_count, "Unterlage", "Unterlagen")}
            </span>
            <span className="inline-flex items-center gap-1">
              <Layers className="size-3.5" aria-hidden="true" />
              {pluralize(stats.cards_total, "Karte", "Karten")}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
