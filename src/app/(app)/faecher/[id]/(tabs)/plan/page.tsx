import type { Metadata } from "next";
import { CalendarDays, Pencil } from "lucide-react";
import { GeneratePlanButton } from "@/components/plan/plan-actions";
import { PlanList } from "@/components/plan/plan-list";
import { EmptyState } from "@/components/state";
import { SubjectFormDialog } from "@/components/subjects/subject-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getSubject } from "@/lib/data";
import { diffDays, formatDateLong, localDateString } from "@/lib/dates";
import { loadPlanItems, rebalancePlans } from "@/lib/plan-service";
import { createSupabaseServerClient, requireProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lernplan" };

export default async function SubjectPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ profile }, subject] = await Promise.all([requireProfile(), getSubject(id)]);
  const supabase = await createSupabaseServerClient();
  const today = localDateString(profile.timezone);

  const editDate = (
    <SubjectFormDialog
      subject={subject}
      trigger={
        <Button variant={subject.exam_date ? "ghost" : "default"} size={subject.exam_date ? "sm" : "default"}>
          {subject.exam_date ? <Pencil aria-hidden="true" /> : <CalendarDays aria-hidden="true" />}
          {subject.exam_date ? "Termin ändern" : "Prüfungstermin eintragen"}
        </Button>
      }
    />
  );

  if (!subject.exam_date) {
    return (
      <EmptyState mood="thinking" title="Wann ist die Prüfung?" action={editDate}>
        Trag den Prüfungstermin ein – dann verteilt Pie den Stoff automatisch auf die Tage bis dahin. Verpasst du mal einen Tag,
        wird alles neu eingeteilt.
      </EmptyState>
    );
  }

  const moved = await rebalancePlans(supabase, today);
  const items = await loadPlanItems(supabase, { subjectId: subject.id });
  const daysLeft = diffDays(today, subject.exam_date);
  const open = items.filter((item) => item.status !== "done");
  const done = items.length - open.length;
  const upcoming = items.filter((item) => item.plan_date >= today || item.status !== "done");

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
        <div>
          <p className="font-heading text-lg font-bold">
            {daysLeft > 1 ? `Noch ${daysLeft} Tage bis zur Prüfung` : daysLeft === 1 ? "Morgen ist Prüfung" : daysLeft === 0 ? "Heute ist Prüfung – du schaffst das! 💗" : "Die Prüfung ist vorbei"}
          </p>
          <p className="text-sm text-muted-foreground">
            {formatDateLong(subject.exam_date)} · Ziel: {subject.daily_minutes} Min. pro Tag
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {editDate}
          {daysLeft >= 0 && items.length > 0 ? <GeneratePlanButton subjectId={subject.id} hasPlan /> : null}
        </div>
        {items.length > 0 ? (
          <div className="w-full">
            <Progress value={done} max={items.length} label="Fortschritt im Lernplan" color={subject.color} />
            <p className="mt-1 text-xs text-muted-foreground">
              {done} von {items.length} Einheiten erledigt
            </p>
          </div>
        ) : null}
      </div>

      {moved > 0 ? (
        <Alert variant="info">
          {moved === 1 ? "Eine verpasste Einheit wurde" : `${moved} verpasste Einheiten wurden`} neu verteilt. Kein Stress – du bist wieder im Plan. 💗
        </Alert>
      ) : null}

      {items.length === 0 ? (
        <EmptyState title="Noch kein Lernplan" action={daysLeft >= 0 ? <GeneratePlanButton subjectId={subject.id} hasPlan={false} /> : undefined}>
          Pie teilt deine Unterlagen, Karten und Quizfragen in tägliche Einheiten ein – mit Probeklausur und lockerem Endspurt vor
          der Prüfung.
        </EmptyState>
      ) : upcoming.length === 0 ? (
        <EmptyState mood="proud" title="Alles erledigt!">
          Du hast jede Einheit aus deinem Plan geschafft. Pie ist richtig stolz auf dich.
        </EmptyState>
      ) : (
        <PlanList items={upcoming} today={today} />
      )}
    </div>
  );
}
