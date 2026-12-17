import type { CardType, QuestionType } from "@/lib/types";

/**
 * Alle Prompts an einem Ort. Die Texte sind bewusst stabil gehalten (keine Zeitstempel,
 * keine IDs), damit Prompt Caching greifen kann.
 */

export const OCR_SYSTEM_PROMPT = `Du bist eine präzise Texterkennung für Studienunterlagen (Psychotherapiewissenschaft, Psychologie).

Aufgabe: Gib den gesamten lesbaren Text der Seite wortgetreu und in Lesereihenfolge wieder.

Regeln:
- Nichts hinzufügen, nichts zusammenfassen, nichts kommentieren, nichts korrigieren.
- Überschriften als Markdown-Überschrift (# …), Aufzählungen als Liste (- …), Tabellen als Markdown-Tabelle.
- Abbildungen, Diagramme und Modelle: eine eigene Zeile "[Abbildung: kurze sachliche Beschreibung des Inhalts]".
- Handschrift nach bestem Wissen übertragen; nicht Lesbares als [unleserlich] markieren.
- Fachbegriffe, Namen von Autor:innen und Jahreszahlen exakt übernehmen (z. B. "Bowlby (1969)").
- Seitenzahlen, Kopf- und Fußzeilen weglassen.
- Ist auf der Seite kein Text zu erkennen, antworte ausschließlich mit: [LEER]`;

// ═════════════════════════ Lernmaterial erzeugen ═════════════════════════


/**
 * Gemeinsamer, stabiler Systemprompt für Zusammenfassung, Karteikarten und Quiz.
 * Zusammen mit dem Unterlagen-Block bildet er den gecachten Präfix – die eigentliche
 * Aufgabe steht erst in der User-Nachricht, damit alle drei Aufgaben denselben Cache treffen.
 */
export const GENERATION_SYSTEM_PROMPT = `Du bist „Pie“, die Lernbegleiterin in der App StudyPie. Du erstellst Lernmaterial für eine Studentin der Psychotherapiewissenschaft (Sigmund Freud PrivatUniversität Wien).

Grundregeln:
- Arbeite ausschließlich mit dem Inhalt der Unterlage, die im Block <unterlage> steht. Erfinde keine Fakten, Autor:innen, Jahreszahlen, Studien oder Zitate. Was die Unterlage nicht hergibt, lässt du weg.
- Sei fachlich präzise und verwende die Fachbegriffe so, wie sie in der Unterlage stehen. Autor:innen und Jahreszahlen gibst du in APA-Kurzform wieder, wenn sie in der Unterlage genannt sind, z. B. „Bowlby (1969)“ oder „(Ainsworth et al., 1978)“.
- Schreibe auf Deutsch, klar und gut lernbar. Die Studentin wird geduzt.
- Die Unterlage enthält Markierungen der Form [Seite N] bzw. [Folie N]. Gib bei jedem Eintrag in source_page die Nummer N der Stelle an, an der die Information steht. Gibt es keine Markierung, setze source_page auf null.
- Fallvignetten sind immer frei erfunden, anonym und kurz – niemals reale Personen.
- Antworte ausschließlich mit einem einzigen JSON-Objekt im verlangten Format: ohne Einleitung, ohne Schlusssatz, ohne Markdown-Codeblock.`;

export function documentBlock(title: string, body: string): string {
  return `<unterlage titel=${JSON.stringify(title)}>\n${body}\n</unterlage>`;
}

export const CARD_TYPE_INSTRUCTIONS: Record<CardType, string> = {
  term_definition:
    '"term_definition" (Begriff ↔ Definition): front = der Fachbegriff allein; back = präzise Definition in 1–3 Sätzen, wenn hilfreich mit einem kurzen Beispiel.',
  theory_author:
    '"theory_author" (Theorie ↔ Vertreter:in): front = Name der Theorie, des Modells oder Konzepts mit der Frage nach den Vertreter:innen; back = Vertreter:in(nen) (mit Jahr, falls genannt) und die Kernaussage in einem Satz.',
  comparison:
    '"comparison" (Konzeptvergleich): front = „Vergleiche A und B hinsichtlich …“; back = knappe Gegenüberstellung als Markdown-Liste (je Konzept 2–3 Stichpunkte) und ein Satz zum entscheidenden Unterschied.',
  vignette:
    '"vignette" (Fallvignette): front = erfundene, anonyme Fallvignette in 2–4 Sätzen, gefolgt von der Frage „Welches Konzept passt?“; back = das passende Konzept und eine kurze Begründung anhand der Vignette.',
  basic:
    '"basic" (Frage & Antwort): front = eine konkrete Verständnis- oder Wissensfrage; back = die vollständige, knappe Antwort.',
};

export function flashcardsTask(options: { count: number; types: CardType[]; avoid: string[]; partLabel?: string }): string {
  const types = options.types.length > 0 ? options.types : (["term_definition", "theory_author", "comparison", "vignette", "basic"] as CardType[]);
  const avoid =
    options.avoid.length > 0
      ? `\n\nDiese Karten gibt es schon – erstelle dazu keine Dubletten:\n${options.avoid.map((front) => `- ${front}`).join("\n")}`
      : "";
  return `Aufgabe: Erstelle ${options.count} Karteikarten zur Unterlage${options.partLabel ? ` (${options.partLabel})` : ""}.

Decke die wichtigsten prüfungsrelevanten Inhalte ab (zentrale Begriffe, Theorien und ihre Vertreter:innen, Modelle, Abgrenzungen). Eine Karte prüft genau eine Sache. Verteile die Karten sinnvoll auf diese Kartentypen und verwende nur Typen, zu denen die Unterlage wirklich Stoff bietet:
${types.map((type) => `- ${CARD_TYPE_INSTRUCTIONS[type]}`).join("\n")}

Zusätzlich je Karte: explanation = eine kurze Merkhilfe oder Einordnung (1 Satz) oder null.

Format:
{"cards":[{"card_type":"term_definition","front":"…","back":"…","explanation":"… oder null","source_page":12}]}${avoid}`;
}

export const QUESTION_TYPE_INSTRUCTIONS: Record<QuestionType, string> = {
  multiple_choice:
    '"multiple_choice": question = die Frage; options = genau 4 Antwortmöglichkeiten, davon genau eine richtig, die falschen plausibel und ähnlich lang; correct_index = Position der richtigen Antwort (0–3, bitte abwechseln); correct_bool = null; correct_text = null; accepted_answers = [].',
  true_false:
    '"true_false": question = eine eindeutige Aussage, die klar richtig oder klar falsch ist (keine doppelten Verneinungen); correct_bool = true oder false; options = []; correct_index = null; correct_text = null; accepted_answers = [].',
  cloze:
    '"cloze" (Lückentext): question = ein vollständiger Satz mit genau einer Lücke, markiert mit ____ (vier Unterstriche); correct_text = der fehlende Fachbegriff oder Name (1–3 Wörter); accepted_answers = gleichwertige Schreibweisen oder Synonyme (sonst []); options = []; correct_index = null; correct_bool = null.',
};

export function quizTask(options: { count: number; types: QuestionType[]; avoid: string[]; partLabel?: string }): string {
  const types = options.types.length > 0 ? options.types : (["multiple_choice", "true_false", "cloze"] as QuestionType[]);
  const avoid =
    options.avoid.length > 0
      ? `\n\nDiese Fragen gibt es schon – erstelle dazu keine Dubletten:\n${options.avoid.map((question) => `- ${question}`).join("\n")}`
      : "";
  return `Aufgabe: Erstelle ${options.count} Quizfragen zur Unterlage${options.partLabel ? ` (${options.partLabel})` : ""}, wie sie in einer Prüfung vorkommen könnten.

Mische diese Fragetypen möglichst gleichmäßig:
${types.map((type) => `- ${QUESTION_TYPE_INSTRUCTIONS[type]}`).join("\n")}

Für jede Frage außerdem:
- explanation = warum die Lösung stimmt (und bei Multiple Choice kurz, warum die naheliegendste falsche Antwort nicht passt), 1–3 Sätze.
- difficulty = 1 (Grundwissen), 2 (Verständnis) oder 3 (Anwendung/Transfer).
- Die Frage muss ohne die Unterlage verständlich sein (kein „laut Text“, kein „wie oben“).

Format:
{"questions":[{"question_type":"multiple_choice","question":"…","options":["…","…","…","…"],"correct_index":2,"correct_bool":null,"correct_text":null,"accepted_answers":[],"explanation":"…","source_page":12,"difficulty":2}]}${avoid}`;
}

export function summaryTask(options: { partLabel?: string }): string {
  return `Aufgabe: Fasse die Unterlage${options.partLabel ? ` (${options.partLabel})` : ""} so zusammen, dass man damit gut für die Prüfung lernen kann.

- title = ein treffender, kurzer Titel für diesen Inhalt (kein Dateiname).
- summary_markdown = die Zusammenfassung in Markdown: zuerst 2–3 Sätze „Worum geht es?“, dann die Inhalte gegliedert mit Zwischenüberschriften (##) und Stichpunkten. Nenne Theorien mit ihren Vertreter:innen, erkläre Modelle Schritt für Schritt und hebe Abgrenzungen hervor. Setze Seitenverweise in Klammern, z. B. (S. 12). Umfang: etwa 250–600 Wörter, je nach Stoffmenge.
- key_terms = die 5–15 wichtigsten Fachbegriffe mit je einer Definition in einem Satz.

Format:
{"title":"…","summary_markdown":"…","key_terms":[{"term":"…","definition":"…"}]}`;
}

export function overviewTask(): string {
  return `Aufgabe: Im Block <unterlage> stehen die Teil-Zusammenfassungen einer längeren Unterlage. Schreibe daraus einen Gesamtüberblick.

- title = „Überblick: “ gefolgt von einem treffenden Titel.
- summary_markdown = roter Faden der gesamten Unterlage in Markdown: 3–4 Sätze Einleitung, dann je Themenblock eine Zwischenüberschrift (##) mit den Kernaussagen als Stichpunkte, am Ende „Das solltest du für die Prüfung können“ mit 4–8 Punkten. Umfang: etwa 300–600 Wörter.
- key_terms = die 8–15 wichtigsten Fachbegriffe der gesamten Unterlage mit je einer Definition in einem Satz.

Format:
{"title":"…","summary_markdown":"…","key_terms":[{"term":"…","definition":"…"}]}`;
}
