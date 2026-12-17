import { describe, expect, it } from "vitest";
import { addDays, diffDays, isIsoDate, localDateString, relativeDay, weekdayIndex } from "@/lib/dates";
import { effectiveStreak, levelFromXp, levelProgress, studiedToday, xpForLevel } from "@/lib/gamification";

describe("Level und XP", () => {
  it("berechnet die Levelgrenzen", () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(xpForLevel(3)).toBe(300);
    expect(xpForLevel(5)).toBe(1000);
  });

  it("ordnet XP dem richtigen Level zu (auch genau auf der Grenze)", () => {
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(99)).toBe(1);
    expect(levelFromXp(100)).toBe(2);
    expect(levelFromXp(299)).toBe(2);
    expect(levelFromXp(300)).toBe(3);
    expect(levelFromXp(-50)).toBe(1);
  });

  it("levelFromXp und xpForLevel sind konsistent", () => {
    for (let level = 1; level <= 40; level += 1) {
      expect(levelFromXp(xpForLevel(level))).toBe(level);
      expect(levelFromXp(xpForLevel(level + 1) - 1)).toBe(level);
    }
  });

  it("liefert den Fortschritt innerhalb des Levels", () => {
    const progress = levelProgress(150);
    expect(progress.level).toBe(2);
    expect(progress.xpIntoLevel).toBe(50);
    expect(progress.xpForNext).toBe(200);
    expect(progress.ratio).toBeCloseTo(0.25);
    expect(progress.title.length).toBeGreaterThan(0);
  });
});

describe("Streak", () => {
  it("zählt, wenn heute oder gestern gelernt wurde", () => {
    expect(effectiveStreak(5, "2026-12-17", "2026-12-17")).toBe(5);
    expect(effectiveStreak(5, "2026-12-16", "2026-12-17")).toBe(5);
  });

  it("verfällt nach einem ausgelassenen Tag", () => {
    expect(effectiveStreak(5, "2026-12-15", "2026-12-17")).toBe(0);
    expect(effectiveStreak(5, null, "2026-12-17")).toBe(0);
  });

  it("funktioniert über Monats- und Jahresgrenzen", () => {
    expect(effectiveStreak(3, "2026-12-31", "2027-01-01")).toBe(3);
    expect(effectiveStreak(3, "2027-02-28", "2027-03-01")).toBe(3);
  });

  it("erkennt, ob heute schon gelernt wurde", () => {
    expect(studiedToday("2026-12-17", "2026-12-17")).toBe(true);
    expect(studiedToday("2026-12-16", "2026-12-17")).toBe(false);
  });
});

describe("Datumshelfer", () => {
  it("rechnet mit Kalendertagen ohne Zeitzonen-Fehler", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(diffDays("2026-12-17", "2026-12-24")).toBe(7);
    expect(diffDays("2026-12-24", "2026-12-17")).toBe(-7);
    // Sommerzeit-Umstellung in Wien (28. März 2027) darf nichts verschieben
    expect(addDays("2027-03-27", 2)).toBe("2027-03-29");
  });

  it("bestimmt den lokalen Kalendertag in Wien", () => {
    // 23:30 UTC ist in Wien (UTC+1 im Winter) schon der nächste Tag
    expect(localDateString("Europe/Vienna", new Date("2026-12-17T23:30:00Z"))).toBe("2026-12-18");
    expect(localDateString("Europe/Vienna", new Date("2026-12-17T10:00:00Z"))).toBe("2026-12-17");
    expect(localDateString("Unsinn/Zone", new Date("2026-12-17T10:00:00Z"))).toBe("2026-12-17");
  });

  it("validiert ISO-Daten", () => {
    expect(isIsoDate("2027-02-28")).toBe(true);
    expect(isIsoDate("2027-02-30")).toBe(false);
    expect(isIsoDate("17.12.2026")).toBe(false);
  });

  it("kennt Wochentage (Montag = 0) und relative Angaben", () => {
    expect(weekdayIndex("2026-12-17")).toBe(3); // Donnerstag
    expect(relativeDay("2026-12-17", "2026-12-17")).toBe("heute");
    expect(relativeDay("2026-12-18", "2026-12-17")).toBe("morgen");
    expect(relativeDay("2026-12-22", "2026-12-17")).toBe("in 5 Tagen");
    expect(relativeDay("2026-12-15", "2026-12-17")).toBe("vor 2 Tagen");
  });
});
