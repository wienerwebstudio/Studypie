import { describe, expect, it } from "vitest";
import {
  buildQueue,
  CARD_STATE,
  createScheduler,
  formatInterval,
  fromFsrsCard,
  isRating,
  previewIntervals,
  retrievability,
  reviewCard,
  shouldRequeue,
  toFsrsCard,
  type FsrsFields,
} from "@/lib/fsrs";

const scheduler = createScheduler({ fuzz: false });
const T0 = new Date("2026-12-17T08:00:00.000Z");
const days = (n: number) => new Date(T0.getTime() + n * 86_400_000);

const newCard = (due: Date = T0): FsrsFields => ({
  due: due.toISOString(),
  stability: 0,
  difficulty: 0,
  elapsed_days: 0,
  scheduled_days: 0,
  learning_steps: 0,
  reps: 0,
  lapses: 0,
  state: 0,
  last_review: null,
});

/** Bringt eine Karte mit „Gut“ in den Wiederholungs-Zustand. */
function graduate(): { card: FsrsFields; at: Date } {
  let card = newCard();
  let at = T0;
  for (let i = 0; i < 6 && card.state !== CARD_STATE.review; i += 1) {
    card = reviewCard(card, 3, at, scheduler).card;
    at = new Date(card.due);
  }
  return { card, at };
}

describe("neue Karten", () => {
  it("„Nochmal“ kommt nach wenigen Minuten wieder, „Leicht“ erst nach Tagen", () => {
    const again = reviewCard(newCard(), 1, T0, scheduler);
    const easy = reviewCard(newCard(), 4, T0, scheduler);
    const againMinutes = (new Date(again.card.due).getTime() - T0.getTime()) / 60_000;
    const easyDays = (new Date(easy.card.due).getTime() - T0.getTime()) / 86_400_000;
    expect(againMinutes).toBeGreaterThan(0);
    expect(againMinutes).toBeLessThanOrEqual(15);
    expect(again.card.state).toBe(CARD_STATE.learning);
    expect(easyDays).toBeGreaterThanOrEqual(1);
    expect(easy.card.state).toBe(CARD_STATE.review);
  });

  it("je besser die Bewertung, desto später die nächste Wiederholung", () => {
    const dues = ([1, 2, 3, 4] as const).map((rating) => new Date(reviewCard(newCard(), rating, T0, scheduler).card.due).getTime());
    expect(dues[0]!).toBeLessThanOrEqual(dues[1]!);
    expect(dues[1]!).toBeLessThanOrEqual(dues[2]!);
    expect(dues[2]!).toBeLessThan(dues[3]!);
  });

  it("zählt Wiederholungen und schreibt einen vollständigen Protokolleintrag", () => {
    const outcome = reviewCard(newCard(), 3, T0, scheduler);
    expect(outcome.card.reps).toBe(1);
    expect(outcome.card.last_review).toBe(T0.toISOString());
    expect(outcome.log).toMatchObject({ rating: 3, state: CARD_STATE.new, reviewed_at: T0.toISOString() });
    expect(outcome.card.stability).toBeGreaterThan(0);
    expect(outcome.card.difficulty).toBeGreaterThanOrEqual(1);
    expect(outcome.card.difficulty).toBeLessThanOrEqual(10);
  });
});

describe("Wiederholungen", () => {
  it("mit „Gut“ wachsen die Abstände von Mal zu Mal", () => {
    let { card, at } = graduate();
    expect(card.state).toBe(CARD_STATE.review);
    const intervals: number[] = [];
    const uncapped = createScheduler({ fuzz: false, maximumInterval: 36500 });
    for (let i = 0; i < 5; i += 1) {
      card = reviewCard(card, 3, at, uncapped).card;
      intervals.push(card.scheduled_days);
      at = new Date(card.due);
    }
    for (let i = 1; i < intervals.length; i += 1) expect(intervals[i]!).toBeGreaterThan(intervals[i - 1]!);
  });

  it("„Nochmal“ bei einer gelernten Karte zählt als Lücke und verkürzt den Abstand drastisch", () => {
    const { card, at } = graduate();
    const good = reviewCard(card, 3, at, scheduler).card;
    const forgotten = reviewCard(card, 1, at, scheduler).card;
    expect(forgotten.lapses).toBe(card.lapses + 1);
    expect(forgotten.state).toBe(CARD_STATE.relearning);
    expect(new Date(forgotten.due).getTime()).toBeLessThan(new Date(good.due).getTime());
    expect(forgotten.stability).toBeLessThan(good.stability);
  });

  it("„Schwer“ erhöht die Schwierigkeit, „Leicht“ senkt sie", () => {
    const { card, at } = graduate();
    const hard = reviewCard(card, 2, at, scheduler).card;
    const easy = reviewCard(card, 4, at, scheduler).card;
    expect(hard.difficulty).toBeGreaterThan(easy.difficulty);
    expect(new Date(hard.due).getTime()).toBeLessThan(new Date(easy.due).getTime());
  });

  it("hält das Maximalintervall ein", () => {
    const capped = createScheduler({ fuzz: false, maximumInterval: 30 });
    const uncapped = createScheduler({ fuzz: false, maximumInterval: 3650 });
    let card = newCard();
    let free = newCard();
    let at = T0;
    let freeAt = T0;
    for (let i = 0; i < 25; i += 1) {
      card = reviewCard(card, 3, at, capped).card;
      at = new Date(card.due);
      free = reviewCard(free, 3, freeAt, uncapped).card;
      freeAt = new Date(free.due);
    }
    expect(card.scheduled_days).toBeLessThanOrEqual(30);
    expect(free.scheduled_days).toBeGreaterThan(30);
    // Auch „Leicht“ bleibt strikt unter dem Limit (ts-fsrs allein würde es leicht überschreiten).
    const easy = reviewCard(card, 4, at, capped).card;
    expect(easy.scheduled_days).toBeLessThanOrEqual(30);
    const dueInDays = (new Date(easy.due).getTime() - at.getTime()) / 86_400_000;
    expect(dueInDays).toBeLessThanOrEqual(30);
  });

  it("ist ohne Zufallsstreuung deterministisch und verändert die Eingabe nicht", () => {
    const { card, at } = graduate();
    const snapshot = JSON.stringify(card);
    const a = reviewCard(card, 3, at, scheduler);
    const b = reviewCard(card, 3, at, scheduler);
    expect(a).toEqual(b);
    expect(JSON.stringify(card)).toBe(snapshot);
  });
});

describe("Umwandlung Datenbank ↔ FSRS", () => {
  it("überlebt den Hin- und Rückweg ohne Verlust", () => {
    const { card } = graduate();
    expect(fromFsrsCard(toFsrsCard(card))).toEqual(card);
  });

  it("behandelt Karten ohne letzte Wiederholung", () => {
    const fsrsCard = toFsrsCard(newCard(days(2)));
    expect(fsrsCard.last_review).toBeUndefined();
    expect(fsrsCard.due.toISOString()).toBe(days(2).toISOString());
    expect(fromFsrsCard(fsrsCard).last_review).toBeNull();
  });

  it("erkennt gültige Bewertungen", () => {
    expect([1, 2, 3, 4].every(isRating)).toBe(true);
    expect([0, 5, "3", null, 2.5].some(isRating)).toBe(false);
  });
});

describe("Anzeige", () => {
  it("formatiert Intervalle auf Deutsch", () => {
    const at = (ms: number) => new Date(T0.getTime() + ms);
    expect(formatInterval(T0, at(30_000))).toBe("1 Min");
    expect(formatInterval(T0, at(10 * 60_000))).toBe("10 Min");
    expect(formatInterval(T0, at(3 * 3_600_000))).toBe("3 Std");
    expect(formatInterval(T0, days(1))).toBe("1 Tag");
    expect(formatInterval(T0, days(12))).toBe("12 Tage");
    expect(formatInterval(T0, days(92))).toBe("3 Mon");
    expect(formatInterval(T0, days(548))).toBe("1,5 J");
  });

  it("liefert für alle vier Knöpfe eine Vorschau in aufsteigender Reihenfolge", () => {
    const preview = previewIntervals(newCard(), T0);
    expect(Object.keys(preview)).toEqual(["1", "2", "3", "4"]);
    expect(preview[1]).toMatch(/Min/);
    expect(preview[4]).toMatch(/Tag/);
  });

  it("berechnet die Abrufwahrscheinlichkeit", () => {
    expect(retrievability(newCard(), T0)).toBe(0);
    const { card } = graduate();
    const atDue = retrievability(card, new Date(card.due));
    const later = retrievability(card, new Date(new Date(card.due).getTime() + 60 * 86_400_000));
    expect(atDue).toBeGreaterThan(0.8);
    expect(atDue).toBeLessThanOrEqual(1);
    expect(later).toBeLessThan(atDue);
  });
});

describe("Lernsitzung zusammenstellen", () => {
  const card = (id: string, state: number, due: Date, extra: Partial<{ suspended: boolean; created_at: string }> = {}) => ({
    id,
    state,
    due: due.toISOString(),
    suspended: extra.suspended ?? false,
    created_at: extra.created_at ?? T0.toISOString(),
  });

  it("nimmt Fälliges zuerst (ältestes voran), dann neue Karten bis zum Limit", () => {
    const queue = buildQueue(
      [
        card("neu-2", 0, T0, { created_at: days(-1).toISOString() }),
        card("faellig-spaet", 2, days(-1)),
        card("neu-1", 0, T0, { created_at: days(-2).toISOString() }),
        card("faellig-frueh", 2, days(-5)),
        card("zukunft", 2, days(3)),
        card("lernen", 1, new Date(T0.getTime() - 60_000)),
        card("neu-3", 0, T0, { created_at: days(0).toISOString() }),
      ],
      { now: T0, newLimit: 2 },
    );
    expect(queue.map((c) => c.id)).toEqual(["faellig-frueh", "faellig-spaet", "lernen", "neu-1", "neu-2"]);
  });

  it("überspringt pausierte Karten und respektiert die Limits", () => {
    const cards = [
      card("pausiert", 2, days(-1), { suspended: true }),
      ...Array.from({ length: 5 }, (_, i) => card(`r${i}`, 2, days(-i - 1))),
      card("neu", 0, T0),
    ];
    const queue = buildQueue(cards, { now: T0, newLimit: 0, reviewLimit: 3 });
    expect(queue.map((c) => c.id)).toEqual(["r4", "r3", "r2"]);
  });

  it("holt kurzfristig fällige Karten in dieselbe Sitzung zurück", () => {
    expect(shouldRequeue({ due: new Date(T0.getTime() + 10 * 60_000).toISOString() }, T0)).toBe(true);
    expect(shouldRequeue({ due: days(1).toISOString() }, T0)).toBe(false);
    const again = reviewCard(newCard(), 1, T0, scheduler).card;
    expect(shouldRequeue(again, T0)).toBe(true);
  });
});
