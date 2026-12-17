import Link from "next/link";
import type { Metadata } from "next";
import { ChevronRight, GraduationCap, Shuffle } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/state";
import { PieMascot } from "@/components/mascot/pie-mascot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getSubjects, getSubjectStats, statsFor } from "@/lib/data";
import { newCardsIntroducedToday } from "@/lib/review-queue";
import { createSupabaseServerClient, requireProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lernen" };

export default async function LearnHubPage() {
  const { profile } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const [subjects, statsMap, introduced] = await Promise.all([getSubjects(), getSubjectStats(), newCardsIntroducedToday(supabase, profile.timezone)]);

  const rows = subjects.map((subject) => ({ subject, stats: statsFor(statsMap, subject.id) }));
  const totalCards = rows.reduce((sum, row) => sum + row.stats.cards_total, 0);
  const due = rows.reduce((sum, row) => sum + row.stats.cards_due, 0);
  const fresh = rows.reduce((sum, row) => sum + row.stats.cards_new, 0);
  const newAllowance = Math.max(0, profile.daily_goal_cards - introduced);
  const newToday = Math.min(fresh, newAllowance);
  const todo = due + newToday;

  if (totalCards === 0) {
    return (
      <>
        <PageHeader title="Lernen" />
        <EmptyState
          title="Noch keine Karten zum Lernen"
          action={
            <Button asChild>
              <Link href="/faecher">Zu deinen Fächern</Link>
            </Button>
          }
        >
          Lade Unterlagen hoch und lass Pie Karteikarten daraus machen – dann wartet hier jeden Tag deine persönliche Lernrunde.
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Lernen" description="Pie zeigt dir jede Karte genau dann wieder, wenn du sie fast vergessen hättest." />

      <section className="flex flex-col items-center gap-4 rounded-3xl bg-gradient-to-br from-pie-red to-pie-bordeaux p-6 text-center text-white shadow-lift sm:flex-row sm:text-left">
        <PieMascot mood={todo > 0 ? "happy" : "proud"} size={104} animated className="drop-shadow-md" />
        <div className="flex-1">
          {todo > 0 ? (
            <>
              <h2 className="text-2xl text-white">{todo === 1 ? "1 Karte wartet" : `${todo} Karten warten`} heute auf dich</h2>
              <p className="mt-1 text-sm text-white/85">
                {due} zum Wiederholen{newToday > 0 ? ` · ${newToday} neue` : ""} – in kleinen Runden schaffst du das locker. 💗
              </p>
            </>
          ) : (
            <>
              <h2 className="text-2xl text-white">Für heute ist alles erledigt!</h2>
              <p className="mt-1 text-sm text-white/85">Stark. Wenn du magst, kannst du frei weiterüben.</p>
            </>
          )}
        </div>
        <div className="flex flex-col gap-2">
          {todo > 0 ? (
            <Button asChild size="lg" variant="secondary" className="bg-white text-pie-bordeaux hover:bg-pie-blush">
              <Link href="/lernen/alle">
                <GraduationCap aria-hidden="true" />
                Jetzt lernen
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="ghost" className="text-white hover:bg-white/15">
            <Link href="/lernen/alle?modus=ueben">
              <Shuffle aria-hidden="true" />
              Frei üben
            </Link>
          </Button>
        </div>
      </section>

      <h2 className="mb-2 mt-7 text-lg">Nach Fach</h2>
      <ul className="flex flex-col gap-2">
        {rows
          .filter((row) => row.stats.cards_total > 0)
          .map(({ subject, stats }) => {
            const subjectTodo = stats.cards_due + Math.min(stats.cards_new, newAllowance);
            return (
              <li key={subject.id}>
                <Link
                  href={`/faecher/${subject.id}/lernen${subjectTodo === 0 ? "?modus=ueben" : ""}`}
                  className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft transition-colors hover:border-input"
                >
                  <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl text-xl" style={{ background: `${subject.color}26` }}>
                    {subject.emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-heading font-bold">{subject.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {stats.cards_due} fällig · {stats.cards_new} neu · {stats.cards_known} gekonnt
                    </span>
                  </span>
                  {subjectTodo > 0 ? <Badge variant="primary">{subjectTodo}</Badge> : <Badge variant="success">erledigt</Badge>}
                  <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
      </ul>
    </>
  );
}
