import { describe, expect, it } from "vitest";
import { reminderMessage } from "@/lib/push";

describe("Erinnerungstexte", () => {
  it("nennt die Anzahl fälliger Karten und führt direkt zur Lernrunde", () => {
    const message = reminderMessage({ name: "Anna", due: 12, streak: 0 });
    expect(message.body).toContain("Anna, 12 Karten warten");
    expect(message.url).toBe("/lernen/alle");
    expect(message.title).not.toContain("🔥");
  });

  it("verwendet die Einzahl und erwähnt einen laufenden Streak", () => {
    const message = reminderMessage({ name: null, due: 1, streak: 5 });
    expect(message.body.startsWith("1 Karte wartet")).toBe(true);
    expect(message.title).toContain("5 Tage");
  });

  it("bleibt freundlich, wenn nichts fällig ist", () => {
    const message = reminderMessage({ name: "  ", due: 0, streak: 1 });
    expect(message.body).toContain("heute ist nichts fällig");
    expect(message.url).toBe("/");
    expect(`${message.title} ${message.body}`).not.toMatch(/vergessen|verpasst|faul/i);
  });
});
