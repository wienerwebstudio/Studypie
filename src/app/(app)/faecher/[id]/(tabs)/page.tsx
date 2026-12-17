import Link from "next/link";
import type { Metadata } from "next";
import { ClipboardCheck, FileUp, GraduationCap, HelpCircle, Layers, MessageCircleHeart } from "lucide-react";
import { EmptyState } from "@/components/state";
import { subjectProgress } from "@/components/subjects/subject-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getSubject, getSubjectStats, statsFor } from "@/lib/data";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const subject = await getSubject(id);
  return { title: subject.name };
}

function ActionTile({
  href,
  icon,
  title,
  text,
  badge,
  primary = false,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  text: string;
  badge?: string;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative flex items-center gap-3 rounded-2xl border p-4 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift",
        primary ? "border-transparent bg-primary text-primary-foreground" : "border-border bg-card",
      )}
    >
      <span
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-xl [&_svg]:size-5",
          primary ? "bg-white/20" : "bg-secondary text-secondary-foreground",
        )}
        aria-hidden="true"
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-heading font-bold leading-tight">{title}</span>
        <span className={cn("block text-sm", primary ? "text-white/85" : "text-muted-foreground")}>{text}</span>
      </span>
      {badge ? (
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 font-heading text-sm font-bold",
            primary ? "bg-white text-primary" : "bg-primary text-primary-foreground",
          )}
        >
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

export default async function SubjectOverviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [subject, statsMap] = await Promise.all([getSubject(id), getSubjectStats()]);
  const stats = statsFor(statsMap, subject.id);
  const base = `/faecher/${subject.id}`;
  const due = stats.cards_due + stats.cards_new;
  const progress = subjectProgress(stats);

  if (stats.documents_count === 0 && stats.cards_total === 0 && stats.questions_total === 0) {
    return (
      <EmptyState
        title="Dieses Fach ist noch leer"
        action={
          <>
            <Button asChild>
              <Link href={`${base}/unterlagen`}>
                <FileUp aria-hidden="true" />
                Unterlagen hochladen
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href={`${base}/karten`}>Karten selbst anlegen</Link>
            </Button>
          </>
        }
      >
        Lade ein Skript, Folien oder ein Foto deiner Mitschrift hoch. Pie liest alles durch und macht daraus Zusammenfassungen,
        Karteikarten und Quizfragen.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {subject.description ? <p className="text-sm text-muted-foreground">{subject.description}</p> : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ActionTile
          href={`${base}/lernen`}
          icon={<GraduationCap />}
          title="Karten lernen"
          text={due > 0 ? "Deine fälligen Karten warten" : stats.cards_total > 0 ? "Alles erledigt – frei üben" : "Noch keine Karten"}
          badge={due > 0 ? String(due) : undefined}
          primary
        />
        <ActionTile
          href={`${base}/chat`}
          icon={<MessageCircleHeart />}
          title="Pie fragen"
          text="Erklären, abfragen, vergleichen"
        />
        <ActionTile
          href={`${base}/quiz`}
          icon={<HelpCircle />}
          title="Quiz"
          text={stats.questions_total > 0 ? `${stats.questions_total} Fragen bereit` : "Noch keine Fragen"}
        />
        <ActionTile href={`${base}/quiz#klausur`} icon={<ClipboardCheck />} title="Probeklausur" text="Mit Zeitlimit und Auswertung" />
      </div>

      <Card>
        <CardContent className="pt-5">
          <div className="mb-1.5 flex items-center justify-between">
            <h2 className="text-base">Dein Fortschritt</h2>
            <span className="font-heading font-bold">{progress} %</span>
          </div>
          <Progress value={progress} label="Lernfortschritt" color={subject.color} className="h-3" />
          <dl className="mt-4 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            {[
              { label: "Neu", value: stats.cards_new },
              { label: "Am Lernen", value: stats.cards_learning },
              { label: "Fällig", value: stats.cards_due },
              { label: "Gekonnt", value: stats.cards_known },
            ].map((item) => (
              <div key={item.label} className="rounded-xl bg-muted px-2 py-2.5">
                <dd className="font-heading text-xl font-bold">{item.value}</dd>
                <dt className="text-xs text-muted-foreground">{item.label}</dt>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <Link href={`${base}/unterlagen`} className="inline-flex items-center gap-1.5 hover:text-foreground">
              <FileUp className="size-4" aria-hidden="true" />
              {stats.documents_count} Unterlagen
            </Link>
            <Link href={`${base}/karten`} className="inline-flex items-center gap-1.5 hover:text-foreground">
              <Layers className="size-4" aria-hidden="true" />
              {stats.cards_total} Karten
            </Link>
            <Link href={`${base}/quiz`} className="inline-flex items-center gap-1.5 hover:text-foreground">
              <HelpCircle className="size-4" aria-hidden="true" />
              {stats.questions_total} Quizfragen
              {stats.questions_correct_ratio != null ? ` · ${Math.round(stats.questions_correct_ratio * 100)} % richtig` : ""}
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
