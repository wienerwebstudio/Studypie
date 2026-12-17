/**
 * Angaben für die Datenschutzseite.
 * ➜ Bitte vor dem Livegang anpassen (Name + Kontakt der Person, die StudyPie betreibt).
 */
export const LEGAL = {
  operatorName: process.env.NEXT_PUBLIC_OPERATOR_NAME || "[Name der Betreiberin / des Betreibers]",
  operatorContact: process.env.NEXT_PUBLIC_OPERATOR_CONTACT || "[E-Mail-Adresse für Datenschutzanfragen]",
  supabaseRegion: process.env.NEXT_PUBLIC_SUPABASE_REGION || "EU (Frankfurt am Main, Deutschland)",
  lastUpdated: "17. Dezember 2026",
} as const;
