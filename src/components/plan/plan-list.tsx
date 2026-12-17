"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";
import { celebrate } from "@/components/celebration";
import { setPlanItemDoneAction } from "@/lib/actions/plan";
import { formatDateLong, relativeDay } from "@/lib/dates";
import { PLAN_KIND_EMOJI } from "@/lib/plan";
import type { StudyPlanItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface PlanSubjectInfo {
  name: string;
  emoji: string;
  color: string;
}

export function planItemHref(item: Pick<StudyPlanItem, "kind" | "subject_id" | "document_id">): string {
  const base = `/faecher/${item.subject_id}`;
  switch (item.kind) {
    case "read":
      return item.document_id ? `${base}/unterlagen/${item.document_id}` : `${base}/unterlagen`;
    case "quiz":
      return `${base}/quiz`;
    case "exam":
      return `${base}/quiz#klausur`;
    default:
      return `${base}/lernen`;
  }
}

interface PlanListProps {
  items: StudyPlanItem[];
  today: string;
  /** Für die fachübergreifende Ansicht: zeigt Emoji + Fachname an. */
  subjects?: Record<string, PlanSubjectInfo>;
  /** Kompakt: ohne Datumsüberschriften (Dashboard „Heute“). */
  compact?: boolean;
}

export function PlanList({ items, today, subjects, compact = false }: PlanListProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(items, (state, update: { id: string; done: boolean }) =>
    state.map((item) => (item.id === update.id ? { ...item, status: update.done ? ("done" as const) : ("planned" as const) } : item)),
  );

  const toggle = (item: StudyPlanItem) => {
    const done = item.status !== "done";
    startTransition(async () => {
      setOptimistic({ id: item.id, done });
      const result = await setPlanItemDoneAction(item.id, done);
      if (!result.ok) {
        toast.error(result.error);
      } else if (done) {
        const dayItems = optimistic.filter((entry) => entry.plan_date === item.plan_date);
        const allDone = dayItems.every((entry) => entry.id === item.id || entry.status === "done");
        if (allDone && item.plan_date === today) {
          toast.success("Tagesplan geschafft – stark! 💗");
          celebrate("confetti");
        } else if (result.data.xpEarned > 0) {
          toast.success(`Erledigt · +${result.data.xpEarned} XP`);
        }
      }
      router.refresh();
    });
  };

  const groups = new Map<string, StudyPlanItem[]>();
  for (const item of optimistic) groups.set(item.plan_date, [...(groups.get(item.plan_date) ?? []), item]);

  return (
    <div className="flex flex-col gap-5">
      {[...groups.entries()].map(([date, dayItems]) => {
        const minutes = dayItems.filter((item) => item.status !== "done").reduce((sum, item) => sum + item.minutes, 0);
        const isToday = date === today;
        return (
          <section key={date} aria-label={formatDateLong(date)}>
            {compact ? null : (
              <h3 className="mb-2 flex items-baseline justify-between gap-2 text-base">
                <span className={cn(isToday && "text-primary dark:text-pie-pink")}>
                  {isToday ? "Heute" : formatDateLong(date)}
                  {!isToday ? <span className="ml-2 text-sm font-normal text-muted-foreground">{relativeDay(date, today)}</span> : null}
                </span>
                {minutes > 0 ? <span className="text-sm font-normal text-muted-foreground">{minutes} Min.</span> : null}
              </h3>
            )}
            <ul className="flex flex-col gap-1.5">
              {dayItems.map((item) => {
                const done = item.status === "done";
                const subject = subjects?.[item.subject_id];
                return (
                  <li
                    key={item.id}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl border bg-card p-3 shadow-soft transition-opacity",
                      done ? "border-transparent opacity-60" : "border-border",
                    )}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={done}
                      aria-label={`„${item.title}“ ${done ? "als offen markieren" : "abhaken"}`}
                      onClick={() => toggle(item)}
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-full border-2 transition-colors",
                        done ? "border-success bg-success text-white dark:text-[#14432a]" : "border-input hover:border-primary",
                      )}
                    >
                      {done ? <Check className="size-4" aria-hidden="true" /> : null}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={cn("font-heading text-[0.95rem] font-bold leading-snug", done && "line-through")}>
                        <span aria-hidden="true">{PLAN_KIND_EMOJI[item.kind]} </span>
                        {item.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {subject ? `${subject.emoji} ${subject.name} · ` : ""}
                        {item.minutes} Min.
                        {item.original_date && !done ? " · neu eingeplant" : ""}
                      </p>
                    </div>
                    {!done ? (
                      <Link
                        href={planItemHref(item)}
                        aria-label={`„${item.title}“ starten`}
                        className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground hover:brightness-95"
                      >
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
