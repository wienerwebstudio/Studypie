import { describe, expect, it } from "vitest";
import { addDays, diffDays } from "@/lib/dates";
import { motivationFor, type MotivationInput } from "@/lib/motivation";
import { buildUnits, createPlan, dateRange, redistribute, spread, type ExistingItem, type PlanUnit } from "@/lib/plan";

const TODAY = "2026-12-17";
const unit = (minutes: number, title = "x", kind: PlanUnit["kind"] = "cards"): PlanUnit => ({ kind, title, minutes, documentId: null });

function minutesPerDay(items: Array<{ date: string; minutes: number }>): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of items) map.set(item.date, (map.get(item.date) ?? 0) + item.minutes);
  return map;
}

describe("buildUnits", () => {
  it("erzeugt pro Unterlage Lesen → Karten → Quiz in dieser Reihenfolge", () => {
    const units = buildUnits([{ id: "d1", title: "Skript", chunkCount: 12, cards: 15, questions: 8 }]);
    expect(units.map((u) => u.kind)).toEqual(["read", "cards", "quiz"]);
    expect(units.every((u) => u.documentId === "d1")).toBe(true);
    expect(units.every((u) => u.minutes >= 10 && u.minutes % 5 === 0)).toBe(true);
  });

  it("teilt viele Karten in mehrere Einheiten und lässt Leeres weg", () => {
    const units = buildUnits([{ id: "d1", title: "Großes Skript", chunkCount: 200, cards: 45, questions: 0 }], 25);
    expect(units.filter((u) => u.kind === "cards" && u.documentId === "d1").map((u) => u.title)).toEqual([
      "Karten lernen: Großes Skript (Teil 1/3)",
      "Karten lernen: Großes Skript (Teil 2/3)",
      "Karten lernen: Großes Skript (Teil 3/3)",
    ]);
    expect(units.some((u) => u.kind === "quiz")).toBe(false);
    expect(units.find((u) => u.kind === "read")!.minutes).toBe(45);
    expect(units.filter((u) => u.documentId === null)).toHaveLength(2);
  });
});

describe("spread – gleichmäßige Verteilung", () => {
  it("behält Reihenfolge und Anzahl und nutzt nur die vorgegebenen Tage", () => {
    const days = dateRange(TODAY, addDays(TODAY, 6));
    const units = Array.from({ length: 20 }, (_, i) => unit(10 + (i % 3) * 5, `u${i}`));
    const placed = spread(units, days);
    expect(placed.map((p) => p.title)).toEqual(units.map((u) => u.title));
    expect(placed.every((p) => days.includes(p.date))).toBe(true);
    for (let i = 1; i < placed.length; i += 1) expect(placed[i]!.date >= placed[i - 1]!.date).toBe(true);
  });

  it("verteilt die Last gleichmäßig (Abweichung höchstens eine Einheit)", () => {
    const days = dateRange(TODAY, addDays(TODAY, 9));
    const placed = spread(Array.from({ length: 40 }, () => unit(15)), days);
    const loads = [...minutesPerDay(placed).values()];
    expect(loads).toHaveLength(10);
    expect(Math.max(...loads) - Math.min(...loads)).toBeLessThanOrEqual(15);
  });

  it("lässt bei wenigen Einheiten keinen Tag doppelt belegt, solange freie Tage da sind", () => {
    const days = dateRange(TODAY, addDays(TODAY, 9));
    const placed = spread([unit(20), unit(20), unit(20)], days);
    expect(new Set(placed.map((p) => p.date)).size).toBe(3);
    expect(placed[0]!.date).toBe(TODAY);
  });

  it("kommt mit Sonderfällen zurecht", () => {
    expect(spread([], [TODAY])).toEqual([]);
    expect(spread([unit(10)], [])).toEqual([]);
    const oneDay = spread([unit(10), unit(20), unit(30)], [TODAY]);
    expect(oneDay.every((p) => p.date === TODAY)).toBe(true);
  });
});

describe("createPlan", () => {
  const units = buildUnits([
    { id: "d1", title: "Skript 1", chunkCount: 30, cards: 40, questions: 12 },
    { id: "d2", title: "Skript 2", chunkCount: 20, cards: 25, questions: 10 },
    { id: "d3", title: "Folien", chunkCount: 10, cards: 12, questions: 6 },
  ]);

  it("plant nichts am Prüfungstag oder danach und nichts in der Vergangenheit", () => {
    const exam = addDays(TODAY, 14);
    const plan = createPlan(units, { today: TODAY, examDate: exam, dailyMinutes: 45 });
    expect(plan.items.length).toBeGreaterThan(units.length);
    for (const item of plan.items) {
      expect(item.date >= TODAY).toBe(true);
      expect(item.date < exam).toBe(true);
    }
  });

  it("enthält jede Lerneinheit genau einmal und in der ursprünglichen Reihenfolge", () => {
    const plan = createPlan(units, { today: TODAY, examDate: addDays(TODAY, 21), dailyMinutes: 45 });
    const learning = plan.items.filter((item) => item.kind !== "exam" && item.kind !== "review");
    expect(learning.map((item) => item.title)).toEqual(units.map((u) => u.title));
  });

  it("legt die Probeklausur zwei Tage vor die Prüfung und endet mit lockerer Wiederholung", () => {
    const exam = addDays(TODAY, 14);
    const plan = createPlan(units, { today: TODAY, examDate: exam, dailyMinutes: 45 });
    const mock = plan.items.find((item) => item.kind === "exam")!;
    expect(mock.date).toBe(addDays(exam, -2));
    const lastDay = plan.items.filter((item) => item.date === addDays(exam, -1));
    expect(lastDay).toHaveLength(1);
    expect(lastDay[0]!.kind).toBe("review");
    // Der neue Stoff ist vor dem Endspurt fertig.
    const lastLearning = plan.items.filter((item) => item.kind === "read" || item.kind === "cards" || item.kind === "quiz").at(-1)!;
    expect(lastLearning.date < mock.date).toBe(true);
  });

  it("vergibt fortlaufende Positionen pro Tag", () => {
    const plan = createPlan(units, { today: TODAY, examDate: addDays(TODAY, 10), dailyMinutes: 45 });
    const byDate = new Map<string, number[]>();
    for (const item of plan.items) byDate.set(item.date, [...(byDate.get(item.date) ?? []), item.position]);
    for (const positions of byDate.values()) expect([...positions].sort((a, b) => a - b)).toEqual(positions.map((_, i) => i));
  });

  it("verzichtet bei sehr wenig Zeit auf den Endspurt und meldet Überlast", () => {
    const plan = createPlan(units, { today: TODAY, examDate: addDays(TODAY, 2), dailyMinutes: 30 });
    expect(plan.items.some((item) => item.kind === "exam")).toBe(false);
    expect(plan.items.every((item) => item.date < addDays(TODAY, 2))).toBe(true);
    expect(plan.overloaded).toBe(true);
    expect(plan.learningDays).toBe(2);
  });

  it("packt alles auf heute, wenn die Prüfung heute oder vorbei ist", () => {
    for (const exam of [TODAY, addDays(TODAY, -3)]) {
      const plan = createPlan(units, { today: TODAY, examDate: exam, dailyMinutes: 45 });
      expect(plan.items.every((item) => item.date === TODAY)).toBe(true);
    }
  });

  it("meldet keine Überlast, wenn genug Zeit ist", () => {
    const plan = createPlan(units, { today: TODAY, examDate: addDays(TODAY, 40), dailyMinutes: 45 });
    expect(plan.overloaded).toBe(false);
    expect(plan.averageMinutes).toBeLessThanOrEqual(45);
  });
});

describe("redistribute – verpasste Tage neu verteilen", () => {
  const exam = addDays(TODAY, 10);
  const item = (id: string, daysFromToday: number, extra: Partial<ExistingItem> = {}): ExistingItem => ({
    id,
    kind: "cards",
    minutes: 15,
    plan_date: addDays(TODAY, daysFromToday),
    position: 0,
    status: "planned",
    ...extra,
  });

  it("tut nichts, wenn nichts verpasst wurde", () => {
    expect(redistribute([item("a", 0), item("b", 3), item("c", -2, { status: "done" })], { today: TODAY, examDate: exam })).toEqual([]);
  });

  it("holt Verpasstes auf heute oder später und lässt Erledigtes unberührt", () => {
    const items = [
      item("erledigt", -3, { status: "done" }),
      item("verpasst-1", -2),
      item("verpasst-2", -1),
      item("heute", 0),
      item("morgen", 1),
      item("spaeter", 4),
    ];
    const moves = redistribute(items, { today: TODAY, examDate: exam });
    expect(moves.some((move) => move.id === "erledigt")).toBe(false);
    const final = new Map(items.map((i) => [i.id, i.plan_date]));
    for (const move of moves) final.set(move.id, move.plan_date);
    for (const id of ["verpasst-1", "verpasst-2", "heute", "morgen", "spaeter"]) {
      expect(final.get(id)! >= TODAY).toBe(true);
      expect(final.get(id)! < exam).toBe(true);
    }
    expect(moves.find((move) => move.id === "verpasst-1")!.moved_from).toBe(addDays(TODAY, -2));
  });

  it("behält die Reihenfolge der offenen Einheiten bei", () => {
    const items = [item("1", -5), item("2", -4), item("3", -1), item("4", 0), item("5", 2), item("6", 5)];
    const moves = redistribute(items, { today: TODAY, examDate: exam });
    const final = items.map((i) => ({ id: i.id, date: moves.find((m) => m.id === i.id)?.plan_date ?? i.plan_date, position: moves.find((m) => m.id === i.id)?.position ?? i.position }));
    const ordered = [...final].sort((a, b) => (a.date === b.date ? a.position - b.position : a.date < b.date ? -1 : 1));
    expect(ordered.map((i) => i.id)).toEqual(["1", "2", "3", "4", "5", "6"]);
  });

  it("verteilt gleichmäßig statt alles auf heute zu stapeln", () => {
    const items = Array.from({ length: 12 }, (_, i) => item(`m${i}`, -12 + i));
    const moves = redistribute(items, { today: TODAY, examDate: exam });
    const perDay = new Map<string, number>();
    for (const move of moves) perDay.set(move.plan_date, (perDay.get(move.plan_date) ?? 0) + 1);
    expect(perDay.size).toBeGreaterThanOrEqual(6);
    expect(Math.max(...perDay.values())).toBeLessThanOrEqual(2);
  });

  it("lässt Probeklausur und Endspurt an ihrem Tag und hält den Lernstoff davor", () => {
    const mockDay = addDays(exam, -2);
    const items = [
      item("verpasst", -1),
      item("stoff", 1),
      item("klausur", diffDays(TODAY, mockDay), { kind: "exam", minutes: 45 }),
      item("locker", diffDays(TODAY, addDays(exam, -1)), { kind: "review", minutes: 20 }),
    ];
    const moves = redistribute(items, { today: TODAY, examDate: exam });
    expect(moves.some((move) => move.id === "klausur" && move.plan_date !== mockDay)).toBe(false);
    expect(moves.some((move) => move.id === "locker" && move.moved_from !== null)).toBe(false);
    for (const move of moves.filter((m) => m.id === "verpasst" || m.id === "stoff")) expect(move.plan_date < mockDay).toBe(true);
  });

  it("zieht eine verpasste Probeklausur nach", () => {
    const items = [item("klausur", -1, { kind: "exam", minutes: 45 }), item("stoff", 2)];
    const moves = redistribute(items, { today: TODAY, examDate: exam });
    const mock = moves.find((move) => move.id === "klausur")!;
    expect(mock.plan_date >= TODAY).toBe(true);
    expect(mock.plan_date < exam).toBe(true);
  });

  it("legt alles auf heute, wenn die Prüfung schon morgen ist oder vorbei wäre", () => {
    const items = [item("a", -2), item("b", -1)];
    const tomorrow = redistribute(items, { today: TODAY, examDate: addDays(TODAY, 1) });
    expect(tomorrow.every((move) => move.plan_date === TODAY)).toBe(true);
    const past = redistribute(items, { today: TODAY, examDate: addDays(TODAY, -1) });
    expect(past.every((move) => move.plan_date === TODAY)).toBe(true);
  });
});

describe("Maskottchen-Reaktion", () => {
  const base: MotivationInput = {
    name: "Anna",
    hour: 9,
    todo: 12,
    reviewedToday: 0,
    studiedToday: false,
    streak: 4,
    daysSinceStudy: 1,
    daysToExam: 20,
    hasContent: true,
  };

  it("begrüßt neue Nutzerinnen", () => {
    expect(motivationFor({ ...base, hasContent: false }).text).toContain("erstes Fach");
  });

  it("ist stolz, wenn alles erledigt ist", () => {
    const result = motivationFor({ ...base, todo: 0, studiedToday: true, reviewedToday: 20 });
    expect(result.mood).toBe("proud");
    expect(result.headline).toBe("20 Karten heute – stark!");
  });

  it("schläft nach längerer Pause – ohne Vorwurf", () => {
    const result = motivationFor({ ...base, daysSinceStudy: 5, streak: 0 });
    expect(result.mood).toBe("sleeping");
    expect(result.text).toContain("Kein Stress");
  });

  it("denkt mit, wenn die Prüfung naht", () => {
    expect(motivationFor({ ...base, daysToExam: 2 }).mood).toBe("thinking");
    expect(motivationFor({ ...base, daysToExam: 1 }).headline).toBe("Morgen ist Prüfung");
    expect(motivationFor({ ...base, daysToExam: 0 }).headline).toBe("Heute ist Prüfungstag!");
  });

  it("erinnert freundlich an Fälliges und den Streak", () => {
    const result = motivationFor(base);
    expect(result.mood).toBe("happy");
    expect(result.headline).toBe("Guten Morgen, Anna!");
    expect(result.text).toContain("12 Karten sind heute fällig");
    expect(result.text).toContain("4-Tage-Streak");
    expect(motivationFor({ ...base, todo: 1, streak: 0 }).text).toContain("1 Karte ist heute fällig");
  });

  it("motiviert zum Weitermachen, wenn schon gelernt wurde", () => {
    const result = motivationFor({ ...base, studiedToday: true, reviewedToday: 8, todo: 4 });
    expect(result.headline).toBe("8 Karten geschafft – weiter so!");
  });
});
