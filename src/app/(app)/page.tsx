import Link from "next/link";
import { ArrowRight, CalendarDays, Flame, GraduationCap, MessageCircleHeart, Plus, Sparkles, Target, Timer } from "lucide-react";
import { PieMascot } from "@/components/mascot/pie-mascot";
import { PlanList, type PlanSubjectInfo } from "@/components/plan/plan-list";
import { examLabel, subjectProgress } from "@/components/subjects/subject-card";
import { SubjectFormDialog } from "@/components/subjects/subject-form";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getSubjects, getSubjectStats, statsFor } from "@/lib/data";
import { addDays, diffDays, localDateString, localHour, startOfLocalDay, weekdayShort } from "@/lib/dates";
import { effectiveStreak, levelProgress, studiedToday as hasStudiedToday } from "@/lib/gamification";
import { motivationFor } from "@/lib/motivation";
import { loadPlanItems, rebalancePlans } from "@/lib/plan-service";
import { newCardsIntroducedToday } from "@/lib/review-queue";
import { createSupabaseServerClient, requireProfile } from "@/lib/supabase/server";
import type { StudySession } from "@/lib/types";
import { cn } from "@/lib/utils";

const ONBOARDING = [
  { title: "Fach anlegen", text: "Zum Beispiel „Entwicklungspsychologie“ – mit Farbe, Emoji und Prüfungstermin." },
  { title: "Unterlagen hochladen", text: "PDF, Word, PowerPoint oder ein Foto deiner Mitschrift. Pie liest alles." },
  { title: "Lernen", text: "Pie erstellt Zusammenfassungen, Karteikarten und Quizfragen – und fragt dich täglich ab." },
];

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ hinweis?: string }> }) {
  const [{ user, profile }, query] = await Promise.all([requireProfile(), searchParams]);
  const supabase = await createSupabaseServerClient();
  const today = localDateString(profile.timezone);
  const name = profile.display_name?.trim() || user.email?.split("@")[0] || "du";

  await rebalancePlans(supabase, today);
  const weekStart = addDays(today, -6);
  const [subjects, statsMap, introduced, planItems, sessionsResult, reviewsResult] = await Promise.all([
    getSubjects(),
    getSubjectStats(),
    newCardsIntroducedToday(supabase, profile.timezone),
    loadPlanItems(supabase, { from: today, to: today }),
    supabase.from("study_sessions").select("local_date, xp_earned, duration_seconds, kind").gte("local_date", weekStart).limit(2000),
    supabase.from("review_logs").select("id", { count: "exact", head: true }).gte("reviewed_at", startOfLocalDay(profile.timezone).toISOString()),
  ]);

  const rows = subjects.map((subject) => ({ subject, stats: statsFor(statsMap, subject.id) }));
  const due = rows.reduce((sum, row) => sum + row.stats.cards_due, 0);
  const fresh = rows.reduce((sum, row) => sum + row.stats.cards_new, 0);
  const totalCards = rows.reduce((sum, row) => sum + row.stats.cards_total, 0);
  const newToday = Math.min(fresh, Math.max(0, profile.daily_goal_cards - introduced));
  const todo = due + newToday;
  const reviewedToday = reviewsResult.count ?? 0;

  const streak = effectiveStreak(profile.streak_current, profile.last_study_date, today);
  const studied = hasStudiedToday(profile.last_study_date, today);
  const level = levelProgress(profile.xp);
  const nextExam = subjects
    .filter((subject) => subject.exam_date && subject.exam_date >= today)
    .sort((a, b) => (a.exam_date! < b.exam_date! ? -1 : 1))[0];

  const motivation = motivationFor({
    name,
    hour: localHour(profile.timezone),
    todo,
    reviewedToday,
    studiedToday: studied,
    streak,
    daysSinceStudy: profile.last_study_date ? diffDays(profile.last_study_date, today) : null,
    daysToExam: nextExam?.exam_date ? diffDays(today, nextExam.exam_date) : null,
    hasContent: subjects.length > 0,
  });

  // Aktivität der letzten 7 Tage
  const sessions = (sessionsResult.data ?? []) as Array<Pick<StudySession, "local_date" | "xp_earned" | "duration_seconds" | "kind">>;
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);
    const xp = sessions.filter((session) => session.local_date === date).reduce((sum, session) => sum + session.xp_earned, 0);
    return { date, xp };
  });
  const weekMax = Math.max(1, ...week.map((day) => day.xp));
  const weekXp = week.reduce((sum, day) => sum + day.xp, 0);

  const planInfo: Record<string, PlanSubjectInfo> = Object.fromEntries(
    subjects.map((subject) => [subject.id, { name: subject.name, emoji: subject.emoji, color: subject.color }]),
  );
  const todaysPlan = planItems.filter((item) => planInfo[item.subject_id]);
  const goalRatio = Math.min(1, reviewedToday / Math.max(1, profile.daily_goal_cards));

  if (subjects.length === 0) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="flex flex-col items-center text-center">
          <PieMascot mood="happy" size={150} animated />
          <h1 className="mt-2 text-3xl">Willkommen, {name}! 💗</h1>
          <p className="mt-2 max-w-md text-muted-foreground">
            Ich bin Pie und lerne ab jetzt mit dir. In drei Schritten hast du dein erstes Lernset:
          </p>
        </div>
        <ol className="mt-6 flex flex-col gap-3">
          {ONBOARDING.map((step, index) => (
            <li key={step.title} className="flex gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-heading font-bold text-primary-foreground">{index + 1}</span>
              <div>
                <h2 className="text-base">{step.title}</h2>
                <p className="text-sm text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex justify-center">
          <SubjectFormDialog
            trigger={
              <Button size="lg">
                <Plus aria-hidden="true" />
                Erstes Fach anlegen
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {query.hinweis === "passwort-geaendert" ? <Alert variant="success">Dein neues Passwort ist gespeichert. 💗</Alert> : null}

      {/* ── Begrüßung + Heute fällig ── */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-pie-red to-pie-bordeaux p-5 text-white shadow-lift sm:p-7">
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 size-56 rounded-full bg-white/10" />
        <div className="relative flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <PieMascot mood={motivation.mood} size={116} animated className="drop-shadow-md" title={`Pie: ${motivation.headline}`} />
          <div className="flex-1">
            <h1 className="text-2xl text-white sm:text-3xl">{motivation.headline}</h1>
            <p className="mt-1.5 text-white/90">{motivation.text}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
              {todo > 0 ? (
                <Button asChild size="lg" variant="secondary" className="bg-white text-pie-bordeaux hover:bg-pie-blush">
                  <Link href="/lernen/alle">
                    <GraduationCap aria-hidden="true" />
                    {todo} {todo === 1 ? "Karte" : "Karten"} lernen
                  </Link>
                </Button>
              ) : totalCards > 0 ? (
                <Button asChild size="lg" variant="secondary" className="bg-white text-pie-bordeaux hover:bg-pie-blush">
                  <Link href="/lernen/alle?modus=ueben">Frei üben</Link>
                </Button>
              ) : (
                <Button asChild size="lg" variant="secondary" className="bg-white text-pie-bordeaux hover:bg-pie-blush">
                  <Link href="/faecher">Unterlagen hochladen</Link>
                </Button>
              )}
              <Button asChild size="lg" variant="ghost" className="text-white hover:bg-white/15">
                <Link href="/chat">
                  <MessageCircleHeart aria-hidden="true" />
                  Pie fragen
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Kennzahlen ── */}
      <section aria-label="Dein Fortschritt" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
              <Target className="size-4" aria-hidden="true" />
              Heute fällig
            </p>
            <p className="mt-1 font-heading text-3xl font-bold">{todo}</p>
            <p className="text-xs text-muted-foreground">
              {due} Wiederholungen · {newToday} neue
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
              <Flame className={cn("size-4", studied && "text-primary dark:text-pie-pink")} aria-hidden="true" />
              Streak
            </p>
            <p className="mt-1 font-heading text-3xl font-bold">
              {streak} <span className="text-base font-semibold text-muted-foreground">{streak === 1 ? "Tag" : "Tage"}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              {studied ? "Heute schon gelernt ✓" : streak > 0 ? "Lern heute, um ihn zu halten" : "Starte heute neu"} · Rekord {Math.max(profile.streak_longest, streak)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
              <Sparkles className="size-4" aria-hidden="true" />
              Level {level.level}
            </p>
            <p className="mt-1 truncate font-heading text-xl font-bold">{level.title}</p>
            <Progress value={level.xpIntoLevel} max={level.xpForNext} label="XP bis zum nächsten Level" className="mt-1.5 h-2" />
            <p className="mt-1 text-xs text-muted-foreground">
              {level.xpIntoLevel} / {level.xpForNext} XP
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <svg viewBox="0 0 44 44" className="size-16 shrink-0 -rotate-90" role="img" aria-label={`Tagesziel: ${reviewedToday} von ${profile.daily_goal_cards} Karten`}>
              <circle cx="22" cy="22" r="18" fill="none" stroke="var(--muted)" strokeWidth="5" />
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke="var(--primary)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={`${goalRatio * 113.1} 113.1`}
              />
            </svg>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-muted-foreground">Tagesziel</p>
              <p className="font-heading text-2xl font-bold leading-tight">
                {reviewedToday}
                <span className="text-base font-semibold text-muted-foreground"> / {profile.daily_goal_cards}</span>
              </p>
              <p className="text-xs text-muted-foreground">{goalRatio >= 1 ? "Geschafft! 💗" : "Karten heute"}</p>
            </div>
          </CardContent>
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex min-w-0 flex-col gap-5">
          {/* ── Plan für heute ── */}
          <section aria-labelledby="today-plan">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="today-plan" className="flex items-center gap-2 text-lg">
                <CalendarDays className="size-5 text-primary dark:text-pie-pink" aria-hidden="true" />
                Heute im Plan
              </h2>
              <Link href="/plan" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline dark:text-pink-300">
                Ganzer Plan
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            {todaysPlan.length > 0 ? (
              <PlanList items={todaysPlan} today={today} subjects={planInfo} compact />
            ) : (
              <p className="rounded-2xl border-2 border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
                Für heute ist nichts eingeplant. Mit einem Prüfungstermin erstellt Pie dir automatisch einen Lernplan.
              </p>
            )}
          </section>

          {/* ── Fächer ── */}
          <section aria-labelledby="subjects-progress">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="subjects-progress" className="text-lg">
                Deine Fächer
              </h2>
              <Link href="/faecher" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline dark:text-pink-300">
                Alle
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            <ul className="flex flex-col gap-2">
              {rows.map(({ subject, stats }) => {
                const progress = subjectProgress(stats);
                const exam = examLabel(subject.exam_date, today);
                const subjectTodo = stats.cards_due + stats.cards_new;
                return (
                  <li key={subject.id}>
                    <Link href={`/faecher/${subject.id}`} className="block rounded-2xl border border-border bg-card p-4 shadow-soft transition-colors hover:border-input">
                      <div className="flex items-center gap-3">
                        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl text-xl" style={{ background: `${subject.color}26` }}>
                          {subject.emoji}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-heading font-bold">{subject.name}</p>
                          <p className={cn("truncate text-xs", exam?.urgent ? "font-semibold text-primary dark:text-pink-300" : "text-muted-foreground")}>
                            {exam?.text ?? "Kein Prüfungstermin"}
                          </p>
                        </div>
                        {subjectTodo > 0 ? <Badge variant="primary">{subjectTodo} offen</Badge> : null}
                        <span className="w-10 text-right font-heading text-sm font-bold">{progress} %</span>
                      </div>
                      <Progress value={progress} label={`Fortschritt in ${subject.name}`} color={subject.color} className="mt-2.5 h-2" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {/* ── Woche ── */}
          <Card>
            <CardContent className="p-4">
              <div className="flex items-baseline justify-between">
                <h2 className="text-base">Diese Woche</h2>
                <span className="text-sm text-muted-foreground">{weekXp} XP</span>
              </div>
              <ol className="mt-3 flex h-28 items-end gap-2" aria-label="XP der letzten 7 Tage">
                {week.map((day) => (
                  <li key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    <span className="sr-only">
                      {weekdayShort(day.date)}: {day.xp} XP
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn("w-full rounded-t-lg", day.xp > 0 ? "bg-gradient-to-t from-pie-red to-pie-pink" : "bg-muted")}
                      style={{ height: `${day.xp > 0 ? Math.max(12, (day.xp / weekMax) * 100) : 6}%` }}
                    />
                    <span aria-hidden="true" className={cn("text-[0.7rem] font-semibold", day.date === today ? "text-foreground" : "text-muted-foreground")}>
                      {weekdayShort(day.date)}
                    </span>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          {/* ── Schnellzugriff ── */}
          <Card>
            <CardContent className="flex flex-col gap-1 p-2">
              {[
                { href: "/timer", icon: Timer, title: "Pomodoro starten", text: `${profile.pomodoro_work_minutes} Min. Fokus, ${profile.pomodoro_break_minutes} Min. Pause` },
                { href: "/chat", icon: MessageCircleHeart, title: "Pie etwas fragen", text: "Erklären, abfragen, vergleichen" },
                { href: "/faecher", icon: Plus, title: "Unterlagen hochladen", text: "Skript, Folien oder Foto" },
              ].map((item) => (
                <Link key={item.href + item.title} href={item.href} className="flex items-center gap-3 rounded-xl p-2.5 hover:bg-muted">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground" aria-hidden="true">
                    <item.icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-heading text-sm font-bold">{item.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{item.text}</span>
                  </span>
                  <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
