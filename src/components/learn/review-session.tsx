"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Pencil, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { celebrate } from "@/components/celebration";
import { CardEditor } from "@/components/content/cards-manager";
import { Markdown } from "@/components/markdown";
import { PieMascot } from "@/components/mascot/pie-mascot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { ActivityResult } from "@/lib/activity";
import { ApiError, postJson } from "@/lib/extract/browser";
import { previewIntervals, RATING_LABELS, reviewCard, shouldRequeue, type ReviewRating } from "@/lib/fsrs";
import { CARD_TYPE_LABELS, type Flashcard } from "@/lib/types";
import { cn, formatDuration } from "@/lib/utils";

interface ReviewSessionProps {
  cards: Flashcard[];
  /** null = gemischte Sitzung über alle Fächer */
  subjectId: string | null;
  title: string;
  backHref: string;
  /** Frei üben: keine Planung, nur „gewusst / nicht gewusst“. */
  practice?: boolean;
  subjectNames?: Record<string, string>;
}

const RATING_STYLES: Record<ReviewRating, string> = {
  1: "bg-[#b91c1c] text-white hover:bg-[#991b1b]",
  2: "bg-[#b45309] text-white hover:bg-[#92400e]",
  3: "bg-[#15803d] text-white hover:bg-[#166534]",
  4: "bg-[#1d4ed8] text-white hover:bg-[#1e40af]",
};

const SWIPE_THRESHOLD = 90;

export function ReviewSession({ cards, subjectId, title, backHref, practice = false, subjectNames = {} }: ReviewSessionProps) {
  const router = useRouter();
  const [queue, setQueue] = useState<Flashcard[]>(cards);
  const [flipped, setFlipped] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [again, setAgain] = useState(0);
  const [drag, setDrag] = useState({ x: 0, active: false });
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<ActivityResult | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [total, setTotal] = useState(cards.length);

  const startedAt = useRef(0);
  const shownAt = useRef(0);
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const stats = useRef({ reviewed: 0, again: 0, reported: 0, reportedAgain: 0 });

  const current = queue[0] ?? null;
  const done = current === null;

  useEffect(() => {
    startedAt.current = Date.now();
    shownAt.current = Date.now();
  }, []);

  const intervals = useMemo(() => (current && !practice ? previewIntervals(current) : null), [current, practice]);

  /** Meldet die bisher noch nicht verbuchten Bewertungen (XP + Streak). */
  const report = useCallback(
    async (beacon = false): Promise<ActivityResult | null> => {
      const pending = stats.current.reviewed - stats.current.reported;
      if (pending <= 0) return null;
      const body = {
        kind: "flashcards" as const,
        subjectId,
        reviewed: pending,
        again: stats.current.again - stats.current.reportedAgain,
        durationSeconds: Math.round((Date.now() - startedAt.current) / 1000),
      };
      stats.current.reported = stats.current.reviewed;
      stats.current.reportedAgain = stats.current.again;
      if (beacon) {
        navigator.sendBeacon?.("/api/activity", new Blob([JSON.stringify(body)], { type: "application/json" }));
        return null;
      }
      try {
        return await postJson<ActivityResult>("/api/activity", body);
      } catch {
        return null;
      }
    },
    [subjectId],
  );

  // Wird die Seite mitten in der Runde verlassen, zählt das bisher Gelernte trotzdem.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void report(true);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      void report(true);
    };
  }, [report]);

  const finish = useCallback(async () => {
    setElapsedSeconds(Math.round((Date.now() - startedAt.current) / 1000));
    const activity = await report();
    if (activity) {
      setResult(activity);
      celebrate(activity.leveledUp ? "confetti" : "hearts");
      if (activity.leveledUp) toast.success(`Level ${activity.level} erreicht! 🎉`);
      router.refresh();
    }
  }, [report, router]);

  const rate = useCallback(
    (rating: ReviewRating) => {
      const card = queue[0];
      if (!card) return;
      const now = new Date();
      const durationMs = Math.min(600_000, Math.max(0, now.getTime() - shownAt.current));

      let next: Flashcard[];
      if (practice) {
        const rest = queue.slice(1);
        next = rating === 1 ? [...rest.slice(0, 3), card, ...rest.slice(3)] : rest;
      } else {
        const outcome = reviewCard(card, rating, now);
        const updated: Flashcard = { ...card, ...outcome.card };
        const rest = queue.slice(1);
        next = shouldRequeue(outcome.card, now) ? [...rest.slice(0, 3), updated, ...rest.slice(3)] : rest;
        void postJson("/api/review", { cardId: card.id, rating, durationMs }).catch((error: unknown) => {
          toast.error("Bewertung nicht gespeichert", {
            description: error instanceof ApiError ? error.message : "Bitte prüf deine Verbindung.",
          });
        });
      }

      stats.current.reviewed += 1;
      if (rating === 1) stats.current.again += 1;
      setReviewed((value) => value + 1);
      if (rating === 1) setAgain((value) => value + 1);
      if (next.length > queue.length - 1) setTotal((value) => value + 1);
      setQueue(next);
      setFlipped(false);
      setDrag({ x: 0, active: false });
      shownAt.current = Date.now();
      if (next.length === 0) void finish();
    },
    [finish, practice, queue],
  );

  // Tastatur: Leertaste/Enter dreht um, 1–4 bewertet, ←/→ = Nochmal/Gut.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (editing || done) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (!flipped) {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          setFlipped(true);
        }
        return;
      }
      if (practice) {
        if (event.key === "1" || event.key === "ArrowLeft") rate(1);
        if (event.key === "2" || event.key === "3" || event.key === "ArrowRight" || event.key === " " || event.key === "Enter") {
          event.preventDefault();
          rate(3);
        }
        return;
      }
      if (event.key >= "1" && event.key <= "4") rate(Number(event.key) as ReviewRating);
      else if (event.key === "ArrowLeft") rate(1);
      else if (event.key === "ArrowRight" || event.key === " " || event.key === "Enter") {
        event.preventDefault();
        rate(3);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [done, editing, flipped, practice, rate]);

  // ── Abschluss ──
  if (done) {
    const known = reviewed - again;
    return (
      <div className="mx-auto flex min-h-[80dvh] max-w-md flex-col items-center justify-center text-center">
        <PieMascot mood={cards.length === 0 ? "sleeping" : "proud"} size={150} animated />
        {cards.length === 0 ? (
          <>
            <h1 className="mt-3 text-2xl">Alles erledigt für heute! 💗</h1>
            <p className="mt-2 text-muted-foreground">Gerade ist keine Karte fällig. Gönn dir eine Pause – oder üb frei weiter.</p>
          </>
        ) : (
          <>
            <h1 className="mt-3 text-2xl">{reviewed} Karten geschafft – stark!</h1>
            <p className="mt-2 text-muted-foreground">
              {known} gewusst{again > 0 ? `, ${again}× „Nochmal“` : ""} · {formatDuration(elapsedSeconds)} Min.
            </p>
            {result ? (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Badge variant="primary" className="px-3 py-1 text-sm">
                  <Sparkles aria-hidden="true" />+{result.xpEarned} XP
                </Badge>
                <Badge className="px-3 py-1 text-sm">🔥 {result.streak} {result.streak === 1 ? "Tag" : "Tage"} Streak</Badge>
                <Badge variant="muted" className="px-3 py-1 text-sm">
                  Level {result.level}
                </Badge>
              </div>
            ) : null}
          </>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button asChild>
            <Link href={backHref}>Fertig</Link>
          </Button>
          {cards.length > 0 ? (
            <Button variant="secondary" onClick={() => window.location.reload()}>
              <RotateCcw aria-hidden="true" />
              Weiterlernen
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  const progress = total > 0 ? ((total - queue.length) / total) * 100 : 0;
  const hint = drag.x > 40 ? "Gut" : drag.x < -40 ? "Nochmal" : null;
  const subjectName = subjectId ? null : subjectNames[current.subject_id];

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-2.75rem)] max-w-2xl flex-col lg:min-h-[calc(100dvh-4.5rem)]">
      {/* ── Kopf ── */}
      <header className="flex items-center gap-2 pb-3">
        <Button asChild variant="ghost" size="icon" aria-label="Runde beenden">
          <Link href={backHref}>
            <ArrowLeft aria-hidden="true" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-sm font-bold">
            {title}
            {practice ? " · frei üben" : ""}
          </p>
          <Progress value={progress} label="Fortschritt in dieser Runde" className="mt-1 h-2" />
        </div>
        <span className="font-heading text-sm font-bold tabular-nums text-muted-foreground" aria-label={`Noch ${queue.length} Karten`}>
          {queue.length}
        </span>
        <Button variant="ghost" size="icon" aria-label="Karte bearbeiten" onClick={() => setEditing(true)}>
          <Pencil aria-hidden="true" />
        </Button>
      </header>

      {/* ── Karte ── */}
      <div className="perspective relative flex-1">
        <div
          role="button"
          tabIndex={0}
          aria-label={flipped ? "Rückseite der Karte" : "Vorderseite der Karte – tippen zum Umdrehen"}
          onClick={() => {
            // Ein Klick direkt nach einer Wischgeste zählt nicht als Tippen.
            if (swiped.current) {
              swiped.current = false;
              return;
            }
            if (!flipped) setFlipped(true);
          }}
          onKeyDown={(event) => {
            if (!flipped && (event.key === "Enter" || event.key === " ")) {
              event.preventDefault();
              event.stopPropagation();
              setFlipped(true);
            }
          }}
          onPointerDown={(event) => {
            swiped.current = false;
            pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          }}
          onPointerMove={(event) => {
            const start = pointer.current;
            if (!start || start.id !== event.pointerId || !flipped) return;
            const dx = event.clientX - start.x;
            const dy = event.clientY - start.y;
            // Erst wenn klar ist, dass waagrecht gewischt wird, übernimmt die Geste (senkrecht = scrollen).
            if (!drag.active && (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.2)) return;
            swiped.current = true;
            setDrag({ x: dx, active: true });
          }}
          onPointerUp={() => {
            pointer.current = null;
            if (!drag.active) return;
            if (drag.x > SWIPE_THRESHOLD) rate(3);
            else if (drag.x < -SWIPE_THRESHOLD) rate(1);
            else setDrag({ x: 0, active: false });
          }}
          onPointerCancel={() => {
            pointer.current = null;
            setDrag({ x: 0, active: false });
          }}
          className={cn(
            "preserve-3d absolute inset-0 touch-pan-y select-none outline-none",
            !drag.active && "transition-transform duration-300 ease-out",
            !flipped && "cursor-pointer",
          )}
          style={{
            transform: `translateX(${drag.x}px) rotate(${drag.x / 28}deg) rotateY(${flipped ? 180 : 0}deg)`,
          }}
        >
          {/* Vorderseite */}
          <div className="backface-hidden absolute inset-0 flex flex-col rounded-3xl border border-border bg-card p-5 shadow-lift sm:p-7">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <Badge>{CARD_TYPE_LABELS[current.card_type]}</Badge>
              {current.state === 0 ? <Badge variant="primary">Neu</Badge> : null}
              {subjectName ? <Badge variant="muted">{subjectName}</Badge> : null}
            </div>
            <div className="flex flex-1 items-center justify-center overflow-y-auto">
              <Markdown className="w-full text-center font-heading text-xl font-bold leading-snug sm:text-2xl">{current.front}</Markdown>
            </div>
            <p className="mt-2 text-center text-xs text-muted-foreground">Tippen oder Leertaste zum Umdrehen</p>
          </div>
          {/* Rückseite */}
          <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col rounded-3xl border border-border bg-surface p-5 shadow-lift sm:p-7">
            <p className="mb-2 line-clamp-2 text-sm font-semibold text-muted-foreground">{current.front}</p>
            <div className="flex-1 overflow-y-auto">
              <Markdown className="text-[1.05rem]">{current.back}</Markdown>
              {current.explanation ? (
                <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">💡 {current.explanation}</p>
              ) : null}
            </div>
            {current.source_label ? <p className="mt-2 truncate text-xs text-muted-foreground">Quelle: {current.source_label}</p> : null}
          </div>
        </div>
        {hint ? (
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute left-1/2 top-6 -translate-x-1/2 rounded-full px-4 py-1.5 font-heading font-bold text-white shadow-lift",
              hint === "Gut" ? "bg-[#15803d]" : "bg-[#b91c1c]",
            )}
          >
            {hint}
          </div>
        ) : null}
      </div>

      {/* ── Aktionen ── */}
      <div className="pb-safe pt-4">
        {!flipped ? (
          <Button size="lg" className="w-full" onClick={() => setFlipped(true)}>
            Antwort zeigen
          </Button>
        ) : practice ? (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => rate(1)} className={cn("rounded-2xl px-3 py-3 font-heading font-bold transition-transform active:scale-95", RATING_STYLES[1])}>
              Nicht gewusst
            </button>
            <button type="button" onClick={() => rate(3)} className={cn("rounded-2xl px-3 py-3 font-heading font-bold transition-transform active:scale-95", RATING_STYLES[3])}>
              Gewusst
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2" role="group" aria-label="Wie gut wusstest du es?">
            {([1, 2, 3, 4] as const).map((rating) => (
              <button
                key={rating}
                type="button"
                onClick={() => rate(rating)}
                className={cn("flex flex-col items-center rounded-2xl px-1 py-2.5 transition-transform active:scale-95", RATING_STYLES[rating])}
              >
                <span className="font-heading text-sm font-bold sm:text-base">{RATING_LABELS[rating]}</span>
                <span className="text-[0.7rem] opacity-90">{intervals?.[rating]}</span>
              </button>
            ))}
          </div>
        )}
        <p className="mt-2 hidden text-center text-xs text-muted-foreground lg:block">
          {flipped ? (practice ? "← nicht gewusst · → gewusst" : "Tasten 1–4 bewerten · ← Nochmal · → oder Leertaste = Gut") : "Leertaste dreht die Karte um"}
        </p>
        <p className="mt-2 text-center text-xs text-muted-foreground lg:hidden">{flipped ? "Wischen: ← Nochmal · Gut →" : "\u00a0"}</p>
      </div>

      <CardEditor
        key={`${current.id}-${editing}`}
        open={editing}
        onOpenChange={setEditing}
        subjectId={current.subject_id}
        card={current}
        onSaved={(saved) => setQueue((list) => list.map((card) => (card.id === saved.id ? { ...card, ...saved } : card)))}
      />
    </div>
  );
}
