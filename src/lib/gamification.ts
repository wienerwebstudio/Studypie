/** XP, Level und Streak – reine Funktionen (getestet in tests/gamification.test.ts). */

export const XP = {
  cardReview: 2,
  cardAgain: 1,
  quizCorrect: 3,
  quizWrong: 1,
  examFinished: 20,
  pomodoroFinished: 15,
  planItemDone: 5,
  chatCardsSaved: 5,
} as const;

/** Gesamt-XP, die man braucht, um ein Level zu erreichen: L1=0, L2=100, L3=300, L4=600 … */
export function xpForLevel(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return 50 * l * (l - 1);
}

export function levelFromXp(xp: number): number {
  const safe = Math.max(0, xp);
  return Math.floor((1 + Math.sqrt(1 + (8 * safe) / 100)) / 2);
}

export interface LevelProgress {
  level: number;
  title: string;
  xpIntoLevel: number;
  xpForNext: number;
  ratio: number;
}

const LEVEL_TITLES = [
  "Krümelchen",
  "Teigkneterin",
  "Kirschpflückerin",
  "Streuselprofi",
  "Kuchenbäckerin",
  "Tortenkünstlerin",
  "Meisterkonditorin",
  "Zuckerbäckerin",
  "Pie-Legende",
  "Pie-Königin",
] as const;

export function levelTitle(level: number): string {
  const index = Math.min(LEVEL_TITLES.length - 1, Math.max(0, Math.floor((level - 1) / 2)));
  return LEVEL_TITLES[index] ?? LEVEL_TITLES[0];
}

export function levelProgress(xp: number): LevelProgress {
  const level = levelFromXp(xp);
  const start = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const xpIntoLevel = Math.max(0, xp - start);
  const xpForNext = next - start;
  return { level, title: levelTitle(level), xpIntoLevel, xpForNext, ratio: xpForNext > 0 ? xpIntoLevel / xpForNext : 0 };
}

/**
 * Der gespeicherte Streak zählt nur, wenn heute oder gestern gelernt wurde –
 * sonst ist er (für die Anzeige) abgelaufen.
 */
export function effectiveStreak(streakCurrent: number, lastStudyDate: string | null, today: string): number {
  if (!lastStudyDate || streakCurrent <= 0) return 0;
  const diff = daysBetween(lastStudyDate, today);
  return diff <= 1 ? streakCurrent : 0;
}

export function studiedToday(lastStudyDate: string | null, today: string): boolean {
  return lastStudyDate === today;
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.UTC(Number(fromIso.slice(0, 4)), Number(fromIso.slice(5, 7)) - 1, Number(fromIso.slice(8, 10)));
  const to = Date.UTC(Number(toIso.slice(0, 4)), Number(toIso.slice(5, 7)) - 1, Number(toIso.slice(8, 10)));
  return Math.round((to - from) / 86_400_000);
}
