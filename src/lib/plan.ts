/**
 * Lernplan: verteilt Lerneinheiten gleichmäßig bis zur Prüfung und verteilt Verpasstes neu.
 * Reine Funktionen ohne Datenbank – getestet in tests/plan.test.ts.
 */
import { addDays, diffDays } from "@/lib/dates";
import type { PlanKind } from "@/lib/types";

export interface PlanUnit {
  kind: PlanKind;
  title: string;
  minutes: number;
  documentId: string | null;
}

export interface PlannedUnit extends PlanUnit {
  date: string;
  position: number;
}

export interface PlanSourceDocument {
  id: string;
  title: string;
  /** Anzahl Abschnitte – Maß für den Leseaufwand */
  chunkCount: number;
  cards: number;
  questions: number;
}

const CARDS_PER_UNIT = 20;

function clampMinutes(value: number, min: number, max: number): number {
  return Math.round(Math.min(max, Math.max(min, value)) / 5) * 5;
}

/** Baut aus den Unterlagen eines Fachs die Lerneinheiten: lesen → Karten → Quiz, Unterlage für Unterlage. */
export function buildUnits(documents: PlanSourceDocument[], looseCards = 0): PlanUnit[] {
  const units: PlanUnit[] = [];
  for (const doc of documents) {
    units.push({
      kind: "read",
      title: `Lesen & zusammenfassen: ${doc.title}`,
      minutes: clampMinutes(doc.chunkCount * 1.5, 10, 45),
      documentId: doc.id,
    });
    const cardUnits = Math.ceil(doc.cards / CARDS_PER_UNIT);
    for (let part = 1; part <= cardUnits; part += 1) {
      const count = part === cardUnits ? doc.cards - CARDS_PER_UNIT * (cardUnits - 1) : CARDS_PER_UNIT;
      units.push({
        kind: "cards",
        title: cardUnits > 1 ? `Karten lernen: ${doc.title} (Teil ${part}/${cardUnits})` : `Karten lernen: ${doc.title}`,
        minutes: clampMinutes(count * 0.75, 10, 20),
        documentId: doc.id,
      });
    }
    if (doc.questions > 0) {
      units.push({ kind: "quiz", title: `Quiz: ${doc.title}`, minutes: clampMinutes(doc.questions * 1, 10, 20), documentId: doc.id });
    }
  }
  const looseUnits = Math.ceil(looseCards / CARDS_PER_UNIT);
  for (let part = 1; part <= looseUnits; part += 1) {
    units.push({
      kind: "cards",
      title: looseUnits > 1 ? `Eigene Karten lernen (Teil ${part}/${looseUnits})` : "Eigene Karten lernen",
      minutes: 15,
      documentId: null,
    });
  }
  return units;
}

/** Alle Kalendertage von `from` bis `to` (jeweils inklusive). */
export function dateRange(from: string, to: string): string[] {
  const length = diffDays(from, to);
  if (length < 0) return [];
  return Array.from({ length: length + 1 }, (_, index) => addDays(from, index));
}

/**
 * Verteilt Einheiten der Reihe nach möglichst gleichmäßig auf die Tage.
 * Jede Einheit bekommt einen Tag; die Reihenfolge bleibt erhalten; kein Tag bleibt
 * leer, solange es genug Einheiten gibt.
 */
export function spread<T extends { minutes: number }>(units: T[], days: string[]): Array<T & { date: string }> {
  if (units.length === 0 || days.length === 0) return [];
  const total = units.reduce((sum, unit) => sum + unit.minutes, 0);
  const result: Array<T & { date: string }> = [];
  let dayIndex = 0;
  let used = 0;
  units.forEach((unit, index) => {
    const remainingUnits = units.length - index;
    const remainingDays = days.length - dayIndex;
    // Ziel für den aktuellen Tag: Rest gleichmäßig auf die übrigen Tage verteilt.
    const assigned = result.reduce((sum, item) => sum + item.minutes, 0);
    const target = (total - assigned + used) / remainingDays;
    const dayHasItems = used > 0;
    const wouldOvershoot = used + unit.minutes / 2 > target;
    const mustLeaveForLaterDays = remainingUnits <= remainingDays - 1;
    if (dayHasItems && dayIndex < days.length - 1 && (wouldOvershoot || mustLeaveForLaterDays)) {
      dayIndex += 1;
      used = 0;
    }
    result.push({ ...unit, date: days[dayIndex] as string });
    used += unit.minutes;
  });
  return result;
}

export interface PlanOptions {
  today: string;
  examDate: string;
  dailyMinutes: number;
}

export interface PlanResult {
  items: PlannedUnit[];
  /** Durchschnittliche Minuten pro Lerntag */
  averageMinutes: number;
  /** true, wenn der Stoff nicht ins gewünschte Tagespensum passt */
  overloaded: boolean;
  learningDays: number;
}

function withPositions<T extends { date: string }>(items: T[]): Array<T & { position: number }> {
  const counters = new Map<string, number>();
  return items.map((item) => {
    const position = counters.get(item.date) ?? 0;
    counters.set(item.date, position + 1);
    return { ...item, position };
  });
}

/**
 * Erstellt den Lernplan bis zur Prüfung.
 *  - Lernphase: alle Einheiten gleichmäßig verteilt.
 *  - Endspurt (wenn genug Zeit ist): Probeklausur zwei Tage vorher, davor/danach Wiederholung,
 *    am Tag vor der Prüfung nur noch eine lockere Runde.
 * Der Prüfungstag selbst bleibt frei.
 */
export function createPlan(units: PlanUnit[], options: PlanOptions): PlanResult {
  const lastDay = addDays(options.examDate, -1);
  let days = dateRange(options.today, lastDay);
  if (days.length === 0) days = [options.today];

  const finale: PlannedUnit[] = [];
  let learningDays = days;
  if (units.length > 0 && days.length >= 5) {
    const dayBefore = days[days.length - 1] as string;
    const examDay = days[days.length - 2] as string;
    finale.push({ kind: "exam", title: "Probeklausur schreiben", minutes: 45, documentId: null, date: examDay, position: 0 });
    finale.push({ kind: "review", title: "Fehler aus der Probeklausur wiederholen", minutes: 20, documentId: null, date: examDay, position: 1 });
    finale.push({ kind: "review", title: "Lockere Wiederholung – morgen ist es so weit 💗", minutes: 20, documentId: null, date: dayBefore, position: 0 });
    learningDays = days.slice(0, -2);
    if (days.length >= 8) {
      const reviewDay = days[days.length - 3] as string;
      finale.unshift({ kind: "review", title: "Schwierige Karten gezielt wiederholen", minutes: 25, documentId: null, date: reviewDay, position: 0 });
      learningDays = days.slice(0, -3);
    }
  }

  const learning = withPositions(spread(units, learningDays));
  const total = units.reduce((sum, unit) => sum + unit.minutes, 0);
  const averageMinutes = learningDays.length > 0 ? Math.round(total / learningDays.length) : total;
  return {
    items: [...learning, ...finale],
    averageMinutes,
    overloaded: averageMinutes > options.dailyMinutes,
    learningDays: learningDays.length,
  };
}

export interface ExistingItem {
  id: string;
  kind: PlanKind;
  minutes: number;
  plan_date: string;
  position: number;
  status: "planned" | "done" | "skipped";
}

export interface PlanMove {
  id: string;
  plan_date: string;
  position: number;
  /** ursprünglicher Tag, wenn die Einheit verschoben wurde */
  moved_from: string | null;
}

/**
 * Verteilt verpasste Einheiten neu: Alles Offene (verpasst + künftig) wird ab heute
 * gleichmäßig bis zum Tag vor der Prüfung verteilt – Reihenfolge bleibt erhalten,
 * Erledigtes wird nicht angefasst. Probeklausur und Endspurt-Wiederholungen bleiben
 * an ihrem Tag, solange der noch nicht vorbei ist.
 */
export function redistribute(items: ExistingItem[], options: { today: string; examDate: string }): PlanMove[] {
  const open = items
    .filter((item) => item.status === "planned")
    .sort((a, b) => (a.plan_date === b.plan_date ? a.position - b.position : a.plan_date < b.plan_date ? -1 : 1));
  if (!open.some((item) => item.plan_date < options.today)) return [];

  const lastDay = addDays(options.examDate, -1);
  let days = dateRange(options.today, lastDay);
  if (days.length === 0) days = [options.today];

  const anchoredKinds: PlanKind[] = ["exam", "review"];
  const anchored = open.filter((item) => anchoredKinds.includes(item.kind) && item.plan_date >= options.today);
  const movable = open.filter((item) => !anchored.includes(item));

  // Lernstoff soll vor dem Endspurt fertig sein – wenn es dort noch freie Tage gibt.
  const firstAnchor = anchored.length > 0 ? anchored.map((item) => item.plan_date).sort()[0] : null;
  const beforeFinale = firstAnchor ? days.filter((day) => day < firstAnchor) : days;
  const targetDays = beforeFinale.length > 0 ? beforeFinale : days;

  const placed = spread(movable, targetDays);
  const byDate = new Map<string, Array<{ id: string; original: string }>>();
  const push = (date: string, id: string, original: string) => {
    const list = byDate.get(date) ?? [];
    list.push({ id, original });
    byDate.set(date, list);
  };
  for (const item of placed) push(item.date, item.id, item.plan_date);
  for (const item of anchored) push(item.plan_date, item.id, item.plan_date);

  const original = new Map(items.map((item) => [item.id, item]));
  const moves: PlanMove[] = [];
  for (const [date, list] of byDate) {
    list.forEach((entry, position) => {
      const before = original.get(entry.id);
      if (!before || (before.plan_date === date && before.position === position)) return;
      moves.push({ id: entry.id, plan_date: date, position, moved_from: before.plan_date !== date ? before.plan_date : null });
    });
  }
  return moves;
}

export const PLAN_KIND_LABELS: Record<PlanKind, string> = {
  read: "Lesen",
  cards: "Karten",
  quiz: "Quiz",
  review: "Wiederholen",
  exam: "Probeklausur",
};

export const PLAN_KIND_EMOJI: Record<PlanKind, string> = {
  read: "📖",
  cards: "🃏",
  quiz: "❓",
  review: "🔁",
  exam: "📝",
};
