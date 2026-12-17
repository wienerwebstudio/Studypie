/** Maskottchen-Reaktion und Motivationstexte fürs Dashboard. Reine Funktionen. */
import type { PieMood } from "@/components/mascot/pie-mascot";

export interface MotivationInput {
  name: string;
  hour: number;
  /** fällige Wiederholungen + neue Karten laut Tagesziel */
  todo: number;
  reviewedToday: number;
  studiedToday: boolean;
  streak: number;
  /** Tage seit der letzten Lerneinheit (null = noch nie gelernt) */
  daysSinceStudy: number | null;
  /** Tage bis zur nächsten Prüfung (null = keine geplant) */
  daysToExam: number | null;
  hasContent: boolean;
}

export interface Motivation {
  mood: PieMood;
  headline: string;
  text: string;
}

export function motivationFor(input: MotivationInput): Motivation {
  const { name, todo, reviewedToday, streak, daysSinceStudy, daysToExam } = input;

  if (!input.hasContent) {
    return {
      mood: "happy",
      headline: `Schön, dass du da bist, ${name}!`,
      text: "Leg dein erstes Fach an und lade ein Skript hoch – Pie macht daraus dein persönliches Lernset.",
    };
  }
  if (daysToExam === 0) {
    return { mood: "proud", headline: "Heute ist Prüfungstag!", text: "Du hast dich vorbereitet. Atme durch – du schaffst das. 💗" };
  }
  if (input.studiedToday && todo === 0) {
    return {
      mood: "proud",
      headline: reviewedToday > 0 ? `${reviewedToday} Karten heute – stark!` : "Alles erledigt für heute!",
      text: streak > 1 ? `${streak} Tage in Folge gelernt. Pie ist richtig stolz auf dich.` : "Pie ist stolz auf dich. Gönn dir eine Pause.",
    };
  }
  if (daysSinceStudy !== null && daysSinceStudy >= 3) {
    return {
      mood: "sleeping",
      headline: `Pie hat dich vermisst, ${name}`,
      text: todo > 0 ? `Kein Stress: Fang mit ein paar Karten an – ${Math.min(todo, 10)} reichen für den Wiedereinstieg.` : "Schön, dass du wieder da bist. Womit möchtest du anfangen?",
    };
  }
  if (daysToExam !== null && daysToExam > 0 && daysToExam <= 3) {
    return {
      mood: "thinking",
      headline: daysToExam === 1 ? "Morgen ist Prüfung" : `Noch ${daysToExam} Tage bis zur Prüfung`,
      text: todo > 0 ? `Heute stehen ${todo} Karten an. Konzentrier dich auf das, was noch wackelt – du schaffst das 💗` : "Du bist gut im Plan. Eine lockere Wiederholung reicht heute.",
    };
  }
  if (input.studiedToday) {
    return {
      mood: "happy",
      headline: reviewedToday > 0 ? `${reviewedToday} Karten geschafft – weiter so!` : "Guter Start heute!",
      text: `Noch ${todo} ${todo === 1 ? "Karte wartet" : "Karten warten"} auf dich.`,
    };
  }
  if (todo > 0) {
    const greeting = input.hour < 11 ? "Guten Morgen" : input.hour < 18 ? "Hallo" : "Guten Abend";
    return {
      mood: "happy",
      headline: `${greeting}, ${name}!`,
      text:
        streak > 0
          ? `${todo} ${todo === 1 ? "Karte ist" : "Karten sind"} heute fällig. Lern heute, dann hältst du deinen ${streak}-Tage-Streak. 🔥`
          : `${todo} ${todo === 1 ? "Karte ist" : "Karten sind"} heute fällig. Zehn Minuten reichen für den Anfang.`,
    };
  }
  return {
    mood: "happy",
    headline: `Hallo ${name}!`,
    text: "Heute ist nichts fällig. Magst du frei üben, ein Quiz machen oder Pie etwas fragen?",
  };
}
