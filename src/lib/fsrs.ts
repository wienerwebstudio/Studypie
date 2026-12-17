/**
 * Spaced Repetition mit FSRS (ts-fsrs). Reine Funktionen – laufen auf dem Server
 * (maßgeblich) und im Browser (nur für die Intervall-Vorschau auf den Knöpfen).
 */
import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card, type FSRS, type Grade } from "ts-fsrs";
import type { Flashcard } from "@/lib/types";

export const RATINGS = [1, 2, 3, 4] as const;
export type ReviewRating = (typeof RATINGS)[number];

export const RATING_LABELS: Record<ReviewRating, string> = {
  1: "Nochmal",
  2: "Schwer",
  3: "Gut",
  4: "Leicht",
};

export const CARD_STATE = { new: State.New, learning: State.Learning, review: State.Review, relearning: State.Relearning } as const;

export interface SchedulerOptions {
  /** Kleine Zufallsstreuung der Intervalle, damit nicht alles am selben Tag fällig wird. In Tests aus. */
  fuzz?: boolean;
  /** Angestrebte Erinnerungsquote (0.9 = 90 %). */
  retention?: number;
  /** Längstes Intervall in Tagen – fürs Studium reicht ein Jahr. */
  maximumInterval?: number;
}

export function createScheduler(options: SchedulerOptions = {}): FSRS {
  return fsrs(
    generatorParameters({
      enable_fuzz: options.fuzz ?? true,
      enable_short_term: true,
      request_retention: options.retention ?? 0.9,
      maximum_interval: options.maximumInterval ?? 365,
    }),
  );
}

const defaultScheduler = createScheduler();
const previewScheduler = createScheduler({ fuzz: false });

/** Felder einer Karte, die FSRS braucht (Teilmenge der Datenbankzeile). */
export type FsrsFields = Pick<
  Flashcard,
  "due" | "stability" | "difficulty" | "elapsed_days" | "scheduled_days" | "learning_steps" | "reps" | "lapses" | "state" | "last_review"
>;

export function toFsrsCard(row: FsrsFields): Card {
  if (row.state === State.New && row.reps === 0) {
    // Neue Karte: frisch initialisieren, Fälligkeit beibehalten.
    return createEmptyCard(new Date(row.due));
  }
  return {
    due: new Date(row.due),
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsed_days,
    scheduled_days: row.scheduled_days,
    learning_steps: row.learning_steps,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state as State,
    last_review: row.last_review ? new Date(row.last_review) : undefined,
  };
}

export function fromFsrsCard(card: Card): FsrsFields {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.toISOString() : null,
  };
}

export interface ReviewOutcome {
  card: FsrsFields;
  log: {
    rating: ReviewRating;
    state: number;
    due: string;
    stability: number;
    difficulty: number;
    elapsed_days: number;
    last_elapsed_days: number;
    scheduled_days: number;
    learning_steps: number;
    reviewed_at: string;
  };
}

function toGrade(rating: ReviewRating): Grade {
  return ([Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as const)[rating - 1] as Grade;
}

export function isRating(value: unknown): value is ReviewRating {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

/** Bewertet eine Karte und liefert den neuen Zustand plus Protokolleintrag. */
export function reviewCard(row: FsrsFields, rating: ReviewRating, now: Date = new Date(), scheduler: FSRS = defaultScheduler): ReviewOutcome {
  const result = scheduler.next(toFsrsCard(row), now, toGrade(rating));
  // ts-fsrs garantiert Schwer < Gut < Leicht und kann das Maximalintervall dadurch um
  // ein, zwei Tage überschreiten. Wir kappen strikt – so bleibt das Limit verlässlich.
  const maximum = scheduler.parameters.maximum_interval;
  if (result.card.state === State.Review && result.card.scheduled_days > maximum) {
    result.card.scheduled_days = maximum;
    result.card.due = new Date(now.getTime() + maximum * 86_400_000);
  }
  return {
    card: fromFsrsCard(result.card),
    log: {
      rating,
      state: result.log.state,
      due: result.log.due.toISOString(),
      stability: result.log.stability,
      difficulty: result.log.difficulty,
      elapsed_days: result.log.elapsed_days,
      last_elapsed_days: result.log.last_elapsed_days,
      scheduled_days: result.log.scheduled_days,
      learning_steps: result.log.learning_steps,
      reviewed_at: now.toISOString(),
    },
  };
}

/** „10 Min“, „3 Std“, „4 Tage“, „2 Mon“ – Abstand bis zur nächsten Wiederholung. */
export function formatInterval(from: Date, due: Date): string {
  const minutes = Math.max(1, Math.round((due.getTime() - from.getTime()) / 60_000));
  if (minutes < 60) return `${minutes} Min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} Std`;
  const days = Math.round(hours / 24);
  if (days < 31) return days === 1 ? "1 Tag" : `${days} Tage`;
  const months = Math.round(days / 30.4);
  if (months < 12) return `${months} Mon`;
  const years = Math.round((days / 365) * 10) / 10;
  return `${String(years).replace(".", ",")} J`;
}

/** Vorschau für die vier Knöpfe: Wann käme die Karte je nach Bewertung wieder? */
export function previewIntervals(row: FsrsFields, now: Date = new Date()): Record<ReviewRating, string> {
  const preview = previewScheduler.repeat(toFsrsCard(row), now);
  return {
    1: formatInterval(now, preview[Rating.Again].card.due),
    2: formatInterval(now, preview[Rating.Hard].card.due),
    3: formatInterval(now, preview[Rating.Good].card.due),
    4: formatInterval(now, preview[Rating.Easy].card.due),
  };
}

/** Karten, die innerhalb dieser Spanne wieder fällig werden, kommen in derselben Sitzung noch einmal. */
export const SESSION_REQUEUE_MS = 20 * 60 * 1000;

export function shouldRequeue(card: Pick<FsrsFields, "due">, now: Date = new Date()): boolean {
  return new Date(card.due).getTime() - now.getTime() <= SESSION_REQUEUE_MS;
}

export interface QueueOptions {
  now?: Date;
  /** Wie viele neue Karten diese Sitzung höchstens einführt. */
  newLimit: number;
  /** Obergrenze fälliger Wiederholungen pro Sitzung. */
  reviewLimit?: number;
}

type Queueable = Pick<Flashcard, "id" | "due" | "state" | "suspended" | "created_at">;

/**
 * Stellt die Lernsitzung zusammen: erst alles Fällige (älteste zuerst),
 * dann neue Karten bis zum Tageslimit.
 */
export function buildQueue<T extends Queueable>(cards: T[], options: QueueOptions): T[] {
  const now = (options.now ?? new Date()).getTime();
  const active = cards.filter((card) => !card.suspended);
  const due = active
    .filter((card) => card.state !== State.New && new Date(card.due).getTime() <= now)
    .sort((a, b) => new Date(a.due).getTime() - new Date(b.due).getTime())
    .slice(0, options.reviewLimit ?? 100);
  const fresh = active
    .filter((card) => card.state === State.New)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .slice(0, Math.max(0, options.newLimit));
  return [...due, ...fresh];
}

/** Aktuelle Abrufwahrscheinlichkeit (0–1) – für Statistik-Anzeigen. */
export function retrievability(row: FsrsFields, now: Date = new Date()): number {
  if (row.state === State.New) return 0;
  return previewScheduler.get_retrievability(toFsrsCard(row), now, false);
}
