import Link from "next/link";
import type { Metadata } from "next";
import { PlanList, type PlanSubjectInfo } from "@/components/plan/plan-list";
import { EmptyState, PageHeader } from "@/components/state";
import { examLabel } from "@/components/subjects/subject-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getSubjects } from "@/lib/data";
import { addDays, localDateString } from "@/lib/dates";
import { loadPlanItems, rebalancePlans } from "@/lib/plan-service";
import { createSupabaseServerClient, requireProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lernplan" };

export default async function PlanPage() {
  const { profile } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const today = localDateString(profile.timezone);
  const moved = await rebalancePlans(supabase, today);
  const [subjects, items] = await Promise.all([getSubjects(), loadPlanItems(supabase, { from: today, to: addDays(today, 13) })]);

  const info: Record<string, PlanSubjectInfo> = Object.fromEntries(
    subjects.map((subject) => [subject.id, { name: subject.name, emoji: subject.emoji, color: subject.color }]),
  );
  const withExam = subjects.filter((subject) => subject.exam_date && subject.exam_date >= today).sort((a, b) => (a.exam_date! < b.exam_date! ? -1 : 1));
  const visible = items.filter((item) => info[item.subject_id]);

  return (
    <>
      <PageHeader title="Dein Lernplan" description="Die nächsten zwei Wochen – über alle Fächer." />

      {withExam.length > 0 ? (
        <ul className="scrollbar-none -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
          {withExam.map((subject) => {
            const label = examLabel(subject.exam_date, today);
            return (
              <li key={subject.id}>
                <Link
                  href={`/faecher/${subject.id}/plan`}
                  className="flex items-center gap-2 whitespace-nowrap rounded-full border border-border bg-card px-3.5 py-2 text-sm font-semibold shadow-soft hover:border-input"
                >
                  <span aria-hidden="true">{subject.emoji}</span>
                  {subject.name}
                  <span className={label?.urgent ? "text-primary dark:text-pie-pink" : "text-muted-foreground"}>· {label?.text.replace("Prüfung ", "")}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}

      {moved > 0 ? (
        <Alert variant="info" className="mb-5">
          {moved === 1 ? "Eine verpasste Einheit wurde" : `${moved} verpasste Einheiten wurden`} neu verteilt. Kein Stress – du bist wieder im Plan. 💗
        </Alert>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          mood="thinking"
          title="Noch nichts geplant"
          action={
            <Button asChild>
              <Link href="/faecher">Zu deinen Fächern</Link>
            </Button>
          }
        >
          Trag bei einem Fach den Prüfungstermin ein und lass Pie einen Lernplan erstellen. Dann siehst du hier jeden Tag, was
          ansteht.
        </EmptyState>
      ) : (
        <PlanList items={visible} today={today} subjects={info} />
      )}
    </>
  );
}
