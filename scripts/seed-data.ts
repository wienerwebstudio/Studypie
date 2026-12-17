/**
 * Demo-Inhalte für das Beispielfach „Entwicklungspsychologie“.
 * Die Texte sind eigens für StudyPie geschrieben (Lehrbuchwissen, keine fremden Skripten).
 */
import type { CardType, KeyTerm, QuestionType } from "../src/lib/types";

export const DEMO_MARKER = "[Demo]";

export const DEMO_SUBJECT = {
  name: "Entwicklungspsychologie",
  emoji: "🧸",
  color: "#F472B6",
  description: `${DEMO_MARKER} Beispielfach zum Ausprobieren – du kannst es jederzeit löschen.`,
  daily_minutes: 30,
};

export const DEMO_DOCUMENT_TITLE = "Skript Entwicklungspsychologie (Demo)";

/** Eine „Seite“ pro Abschnitt – so funktionieren Suche, Chat und Quellenangaben sofort. */
export const DEMO_PAGES: Array<{ page: number; heading: string; text: string }> = [
  {
    page: 1,
    heading: "1 Gegenstand der Entwicklungspsychologie",
    text: `1 Gegenstand der Entwicklungspsychologie

Die Entwicklungspsychologie beschreibt und erklärt Veränderungen im Erleben und Verhalten über die gesamte Lebensspanne – von der Zeugung bis ins hohe Alter. Sie fragt, was sich verändert, wann es sich verändert und warum.

Zentrale Grundfragen sind das Zusammenspiel von Anlage und Umwelt, das Verhältnis von Reifung und Lernen sowie die Frage, ob Entwicklung kontinuierlich oder in Stufen verläuft. Als sensible Phasen bezeichnet man Zeitfenster, in denen bestimmte Erfahrungen besonders nachhaltig wirken.

Die Psychologie der Lebensspanne nach Baltes (1987) betont, dass Entwicklung lebenslang stattfindet, in verschiedene Richtungen verlaufen kann (Multidirektionalität), immer Gewinne und Verluste umfasst und veränderbar bleibt (Plastizität).`,
  },
  {
    page: 2,
    heading: "2 Kognitive Entwicklung nach Piaget",
    text: `2 Kognitive Entwicklung nach Piaget

Jean Piaget versteht das Kind als aktiven Konstrukteur seines Wissens. Wissen ist in Schemata organisiert. Bei der Assimilation werden neue Erfahrungen in ein bestehendes Schema eingeordnet; bei der Akkommodation wird das Schema selbst verändert, weil die Erfahrung nicht hineinpasst. Das Streben nach einem Gleichgewicht zwischen beiden Prozessen heißt Äquilibration.

Piaget unterscheidet vier Stadien: Im sensumotorischen Stadium (0–2 Jahre) erwirbt das Kind die Objektpermanenz. Im präoperationalen Stadium (2–7 Jahre) ist das Denken egozentrisch und anschaulich; die Erhaltung von Mengen (Invarianz) wird noch nicht verstanden. Im konkret-operationalen Stadium (7–11 Jahre) gelingen logische Operationen an konkreten Inhalten, etwa Reversibilität und Klassifikation. Im formal-operationalen Stadium (ab etwa 11–12 Jahren) wird abstraktes und hypothetisch-deduktives Denken möglich.

Kritisiert wird, dass Piaget die Fähigkeiten junger Kinder unterschätzt und soziale wie kulturelle Einflüsse zu wenig berücksichtigt hat.`,
  },
  {
    page: 3,
    heading: "3 Soziokulturelle Theorie nach Wygotski",
    text: `3 Soziokulturelle Theorie nach Wygotski

Lew Wygotski betont, dass sich Denken im sozialen Austausch entwickelt. Höhere geistige Funktionen entstehen zuerst zwischen Menschen und werden erst danach verinnerlicht.

Die Zone der nächsten Entwicklung bezeichnet den Bereich zwischen dem, was ein Kind bereits allein kann, und dem, was es mit Unterstützung einer kompetenteren Person schafft. Lernen ist dort am wirksamsten. Die dazu passende, schrittweise zurückgenommene Hilfestellung wird als Scaffolding bezeichnet – ein Begriff, den Wood, Bruner und Ross (1976) geprägt haben.

Sprache ist für Wygotski das wichtigste Werkzeug des Denkens: Aus dem lauten Selbstgespräch des Kindes wird allmählich das innere Sprechen, mit dem es sein Handeln steuert.`,
  },
  {
    page: 4,
    heading: "4 Bindungstheorie",
    text: `4 Bindungstheorie

John Bowlby (1969) beschreibt Bindung als angeborenes Verhaltenssystem: Bei Angst, Müdigkeit oder Trennung sucht das Kind die Nähe einer vertrauten Bezugsperson. Aus den frühen Erfahrungen entsteht ein inneres Arbeitsmodell – verinnerlichte Erwartungen darüber, ob andere verfügbar sind und ob man selbst liebenswert ist.

Mary Ainsworth zeigte, dass die Bezugsperson als sichere Basis dient, von der aus das Kind die Umwelt erkundet. Mit dem Fremde-Situations-Test (Ainsworth et al., 1978) unterschied sie drei Bindungsmuster: unsicher-vermeidend (Typ A), sicher (Typ B) und unsicher-ambivalent (Typ C). Main und Solomon (1986) ergänzten das desorganisierte Muster (Typ D).

Als wichtigste Bedingung einer sicheren Bindung gilt die Feinfühligkeit der Bezugsperson: Sie nimmt die Signale des Kindes wahr, deutet sie richtig und reagiert prompt und angemessen.`,
  },
  {
    page: 5,
    heading: "5 Psychosoziale Entwicklung nach Erikson",
    text: `5 Psychosoziale Entwicklung nach Erikson

Erik H. Erikson (1950) beschreibt Entwicklung als Abfolge von acht psychosozialen Krisen, die sich über die gesamte Lebensspanne erstrecken. Jede Krise stellt eine Aufgabe, deren Bewältigung die weitere Entwicklung prägt.

Die acht Stufen sind: Urvertrauen gegen Urmisstrauen (erstes Lebensjahr), Autonomie gegen Scham und Zweifel (zweites bis drittes Lebensjahr), Initiative gegen Schuldgefühl (viertes bis fünftes Lebensjahr), Werksinn gegen Minderwertigkeitsgefühl (Schulalter), Identität gegen Identitätsdiffusion (Adoleszenz), Intimität gegen Isolation (frühes Erwachsenenalter), Generativität gegen Stagnation (mittleres Erwachsenenalter) und Ich-Integrität gegen Verzweiflung (hohes Alter).

Im Unterschied zu Freud betont Erikson die sozialen und kulturellen Einflüsse und versteht Entwicklung als lebenslangen Prozess.`,
  },
  {
    page: 6,
    heading: "6 Moralentwicklung und Entwicklungsaufgaben",
    text: `6 Moralentwicklung und Entwicklungsaufgaben

Lawrence Kohlberg untersuchte moralisches Urteilen mit Dilemmata wie dem Heinz-Dilemma. Entscheidend ist nicht die Antwort, sondern die Begründung. Er unterscheidet drei Niveaus mit je zwei Stufen: Auf dem präkonventionellen Niveau orientiert sich das Urteil an Strafe und eigenem Nutzen, auf dem konventionellen Niveau an Erwartungen anderer und an Recht und Ordnung, auf dem postkonventionellen Niveau an Sozialvertrag und universellen ethischen Prinzipien.

Carol Gilligan (1982) kritisierte, Kohlbergs Modell betone einseitig eine Gerechtigkeitsmoral und vernachlässige eine Moral der Fürsorge.

Robert Havighurst (1948) prägte den Begriff der Entwicklungsaufgaben: Anforderungen, die sich in einem bestimmten Lebensabschnitt stellen und deren Bewältigung spätere Aufgaben erleichtert. Sie entstehen aus körperlicher Reifung, gesellschaftlichen Erwartungen und individuellen Zielen.`,
  },
];

export const DEMO_SUMMARY: { title: string; content: string; key_terms: KeyTerm[] } = {
  title: "Überblick: Grundlagen der Entwicklungspsychologie",
  content: `Die Entwicklungspsychologie untersucht Veränderungen im Erleben und Verhalten über die **gesamte Lebensspanne** (S. 1). Das Demo-Skript stellt fünf klassische Zugänge vor.

## Kognitive Entwicklung – Piaget
- Wissen ist in **Schemata** organisiert; **Assimilation** ordnet Neues ein, **Akkommodation** verändert das Schema (S. 2)
- Vier Stadien: sensumotorisch, präoperational, konkret-operational, formal-operational (S. 2)

## Soziokulturelle Theorie – Wygotski
- Denken entsteht im sozialen Austausch; **Zone der nächsten Entwicklung** (S. 3)
- **Scaffolding** als schrittweise zurückgenommene Hilfe (Wood, Bruner & Ross, 1976) (S. 3)

## Bindung – Bowlby und Ainsworth
- Bindung als angeborenes Verhaltenssystem, **inneres Arbeitsmodell** (Bowlby, 1969) (S. 4)
- Fremde-Situations-Test: Typ A, B, C (Ainsworth et al., 1978), Typ D (Main & Solomon, 1986) (S. 4)

## Psychosoziale Entwicklung – Erikson
- Acht Krisen von **Urvertrauen gegen Urmisstrauen** bis **Ich-Integrität gegen Verzweiflung** (S. 5)

## Moral und Entwicklungsaufgaben
- Kohlberg: präkonventionell, konventionell, postkonventionell; Kritik von Gilligan (1982) (S. 6)
- Havighurst (1948): **Entwicklungsaufgaben** (S. 6)

## Das solltest du für die Prüfung können
- Assimilation und Akkommodation an einem Beispiel unterscheiden
- Die vier Stadien Piagets mit je einem Merkmal nennen
- Die Bindungsmuster A–D beschreiben
- Eriksons Stufen in der richtigen Reihenfolge wiedergeben
- Kohlbergs Niveaus erklären und Gilligans Kritik einordnen`,
  key_terms: [
    { term: "Assimilation", definition: "Einordnen neuer Erfahrungen in ein bestehendes Schema." },
    { term: "Akkommodation", definition: "Veränderung eines Schemas, weil eine neue Erfahrung nicht hineinpasst." },
    { term: "Objektpermanenz", definition: "Wissen, dass Dinge weiter existieren, auch wenn man sie nicht wahrnimmt." },
    { term: "Zone der nächsten Entwicklung", definition: "Bereich zwischen dem, was ein Kind allein kann, und dem, was es mit Hilfe schafft." },
    { term: "Inneres Arbeitsmodell", definition: "Verinnerlichte Erwartungen über die Verfügbarkeit von Bezugspersonen und den eigenen Wert." },
    { term: "Feinfühligkeit", definition: "Signale des Kindes wahrnehmen, richtig deuten und prompt sowie angemessen reagieren." },
    { term: "Entwicklungsaufgabe", definition: "Anforderung, die sich in einem bestimmten Lebensabschnitt stellt (Havighurst)." },
  ],
};

export interface DemoCard {
  card_type: CardType;
  front: string;
  back: string;
  explanation?: string;
  page: number;
}

export const DEMO_CARDS: DemoCard[] = [
  // Begriff ↔ Definition
  { card_type: "term_definition", front: "Assimilation", back: "Neue Erfahrungen werden in ein bestehendes Schema eingeordnet (Piaget).", explanation: "Die Welt wird an das Schema angepasst.", page: 2 },
  { card_type: "term_definition", front: "Akkommodation", back: "Ein bestehendes Schema wird verändert oder erweitert, weil eine neue Erfahrung nicht hineinpasst (Piaget).", explanation: "Das Schema wird an die Welt angepasst.", page: 2 },
  { card_type: "term_definition", front: "Objektpermanenz", back: "Das Wissen, dass Objekte weiter existieren, auch wenn man sie nicht sieht. Sie wird im sensumotorischen Stadium erworben.", page: 2 },
  { card_type: "term_definition", front: "Zone der nächsten Entwicklung", back: "Der Bereich zwischen dem, was ein Kind bereits allein kann, und dem, was es mit Unterstützung einer kompetenteren Person schafft (Wygotski).", page: 3 },
  { card_type: "term_definition", front: "Scaffolding", back: "Hilfestellung, die genau an den Lernstand angepasst ist und schrittweise zurückgenommen wird (Wood, Bruner & Ross, 1976).", explanation: "Scaffold = Baugerüst: Es kommt weg, wenn das Haus steht.", page: 3 },
  { card_type: "term_definition", front: "Inneres Arbeitsmodell", back: "Verinnerlichte Erwartungen darüber, ob Bezugspersonen verfügbar sind und ob man selbst liebenswert ist – entstanden aus frühen Bindungserfahrungen.", page: 4 },
  { card_type: "term_definition", front: "Feinfühligkeit", back: "Die Bezugsperson nimmt die Signale des Kindes wahr, deutet sie richtig und reagiert prompt und angemessen.", explanation: "Vier Schritte: wahrnehmen, deuten, prompt, angemessen.", page: 4 },
  { card_type: "term_definition", front: "Entwicklungsaufgabe", back: "Eine Anforderung, die sich in einem bestimmten Lebensabschnitt stellt und deren Bewältigung spätere Aufgaben erleichtert (Havighurst, 1948).", page: 6 },
  // Theorie ↔ Vertreter:in
  { card_type: "theory_author", front: "Bindungstheorie – wer hat sie begründet?", back: "John Bowlby (1969). Kernaussage: Kinder haben ein angeborenes Bedürfnis, bei Belastung die Nähe einer vertrauten Bezugsperson zu suchen.", page: 4 },
  { card_type: "theory_author", front: "Fremde-Situations-Test – von wem?", back: "Mary Ainsworth (Ainsworth et al., 1978). Damit lassen sich Bindungsmuster von Kleinkindern beobachten.", page: 4 },
  { card_type: "theory_author", front: "Stufenmodell der psychosozialen Entwicklung – von wem?", back: "Erik H. Erikson (1950). Kernaussage: Entwicklung verläuft über acht psychosoziale Krisen durch die gesamte Lebensspanne.", page: 5 },
  { card_type: "theory_author", front: "Stufen des moralischen Urteils – von wem?", back: "Lawrence Kohlberg. Kernaussage: Moralisches Urteilen entwickelt sich über drei Niveaus mit je zwei Stufen; entscheidend ist die Begründung.", page: 6 },
  { card_type: "theory_author", front: "Soziokulturelle Theorie der Entwicklung – von wem?", back: "Lew Wygotski. Kernaussage: Höhere geistige Funktionen entstehen zuerst im sozialen Austausch und werden dann verinnerlicht.", page: 3 },
  { card_type: "theory_author", front: "Wer ergänzte das desorganisierte Bindungsmuster (Typ D)?", back: "Mary Main und Judith Solomon (1986).", page: 4 },
  // Konzeptvergleich
  {
    card_type: "comparison",
    front: "Vergleiche Assimilation und Akkommodation hinsichtlich dessen, was sich verändert.",
    back: "- **Assimilation:** Das Schema bleibt gleich, die Erfahrung wird eingeordnet.\n- **Akkommodation:** Das Schema wird verändert.\n\nEntscheidend: Bei der Akkommodation passt sich das Denken an, bei der Assimilation die Deutung der Erfahrung.",
    page: 2,
  },
  {
    card_type: "comparison",
    front: "Vergleiche Piaget und Wygotski hinsichtlich der Rolle des sozialen Umfelds.",
    back: "- **Piaget:** Das Kind konstruiert Wissen vor allem selbst in der Auseinandersetzung mit der Umwelt.\n- **Wygotski:** Denken entwickelt sich im sozialen Austausch und wird dann verinnerlicht.\n\nEntscheidend: Für Wygotski geht Lernen der Entwicklung voraus (Zone der nächsten Entwicklung).",
    page: 3,
  },
  {
    card_type: "comparison",
    front: "Vergleiche unsicher-vermeidende (Typ A) und unsicher-ambivalente (Typ C) Bindung in der Fremden Situation.",
    back: "- **Typ A:** wirkt bei der Trennung unbeeindruckt, meidet bei der Rückkehr die Nähe.\n- **Typ C:** ist bei der Trennung stark belastet, sucht bei der Rückkehr Nähe und wehrt sie zugleich ab.\n\nEntscheidend: A unterdrückt das Bindungsverhalten, C zeigt es übersteigert.",
    page: 4,
  },
  // Fallvignetten
  {
    card_type: "vignette",
    front: "Der dreijährige Jonas sieht zum ersten Mal ein Pony und ruft begeistert: „Schau, ein großer Hund!“\n\nWelches Konzept passt?",
    back: "**Assimilation** (Piaget): Jonas ordnet das Unbekannte in sein vorhandenes Schema „Hund“ ein.",
    explanation: "Sobald er ein neues Schema „Pferd“ bildet, wäre es Akkommodation.",
    page: 2,
  },
  {
    card_type: "vignette",
    front: "Die 14 Monate alte Mia weint kurz, als ihr Vater den Raum verlässt. Bei seiner Rückkehr lässt sie sich rasch trösten und spielt dann weiter.\n\nWelches Konzept passt?",
    back: "**Sichere Bindung (Typ B)** nach Ainsworth: Belastung bei der Trennung, schnelle Beruhigung bei der Rückkehr, danach wieder Erkunden.",
    page: 4,
  },
  {
    card_type: "vignette",
    front: "Die fünfjährige Lea sieht zu, wie Saft aus einem breiten Glas in ein schmales, hohes Glas gegossen wird, und sagt: „Jetzt ist es mehr!“\n\nWelches Konzept passt?",
    back: "**Fehlende Mengenerhaltung (Invarianz)** im präoperationalen Stadium nach Piaget: Lea achtet nur auf die Höhe.",
    page: 2,
  },
  {
    card_type: "vignette",
    front: "Der 16-jährige Paul probiert verschiedene Freundeskreise und Stile aus und fragt sich, wer er eigentlich sein will.\n\nWelche Stufe nach Erikson passt?",
    back: "**Identität gegen Identitätsdiffusion** – die Krise der Adoleszenz.",
    page: 5,
  },
  // Frage & Antwort
  { card_type: "basic", front: "Nenne die vier Stadien der kognitiven Entwicklung nach Piaget in der richtigen Reihenfolge.", back: "1. Sensumotorisch (0–2)\n2. Präoperational (2–7)\n3. Konkret-operational (7–11)\n4. Formal-operational (ab etwa 11–12)", page: 2 },
  { card_type: "basic", front: "Welche drei Niveaus des moralischen Urteils unterscheidet Kohlberg?", back: "Präkonventionell, konventionell und postkonventionell – mit je zwei Stufen.", page: 6 },
  { card_type: "basic", front: "Was kritisierte Carol Gilligan (1982) an Kohlbergs Modell?", back: "Es betone einseitig eine Gerechtigkeitsmoral und vernachlässige eine Moral der Fürsorge.", page: 6 },
];

export interface DemoQuestion {
  question_type: QuestionType;
  question: string;
  options?: string[];
  correct_index?: number;
  correct_bool?: boolean;
  correct_text?: string;
  accepted_answers?: string[];
  explanation: string;
  difficulty: 1 | 2 | 3;
  page: number;
}

export const DEMO_QUESTIONS: DemoQuestion[] = [
  {
    question_type: "multiple_choice",
    question: "Wer begründete die Bindungstheorie?",
    options: ["Jean Piaget", "John Bowlby", "Erik H. Erikson", "Lawrence Kohlberg"],
    correct_index: 1,
    explanation: "Bowlby (1969) beschrieb Bindung als angeborenes Verhaltenssystem. Piaget steht für die kognitive Entwicklung.",
    difficulty: 1,
    page: 4,
  },
  {
    question_type: "multiple_choice",
    question: "In welchem Stadium nach Piaget erwirbt das Kind die Objektpermanenz?",
    options: ["Sensumotorisches Stadium", "Präoperationales Stadium", "Konkret-operationales Stadium", "Formal-operationales Stadium"],
    correct_index: 0,
    explanation: "Die Objektpermanenz entsteht im sensumotorischen Stadium (0–2 Jahre).",
    difficulty: 1,
    page: 2,
  },
  {
    question_type: "multiple_choice",
    question: "Ein Kind ist bei der Trennung stark belastet, sucht bei der Rückkehr Nähe und wehrt sie zugleich wütend ab. Welches Bindungsmuster liegt vor?",
    options: ["Sicher (Typ B)", "Unsicher-vermeidend (Typ A)", "Unsicher-ambivalent (Typ C)", "Desorganisiert (Typ D)"],
    correct_index: 2,
    explanation: "Das gleichzeitige Suchen und Abwehren von Nähe ist typisch für Typ C. Typ A würde die Nähe meiden.",
    difficulty: 3,
    page: 4,
  },
  {
    question_type: "multiple_choice",
    question: "Welche Krise ordnet Erikson der Adoleszenz zu?",
    options: ["Initiative gegen Schuldgefühl", "Werksinn gegen Minderwertigkeitsgefühl", "Intimität gegen Isolation", "Identität gegen Identitätsdiffusion"],
    correct_index: 3,
    explanation: "In der Adoleszenz steht die Identitätsfindung im Mittelpunkt. Intimität gegen Isolation folgt im frühen Erwachsenenalter.",
    difficulty: 2,
    page: 5,
  },
  {
    question_type: "multiple_choice",
    question: "Was bezeichnet Wygotski als Zone der nächsten Entwicklung?",
    options: [
      "Das Stadium, das ein Kind als Nächstes von selbst erreicht",
      "Den Bereich zwischen selbstständigem Können und dem, was mit Unterstützung gelingt",
      "Die Phase, in der Sprache erworben wird",
      "Das Zeitfenster, in dem Bindung entsteht",
    ],
    correct_index: 1,
    explanation: "Gemeint ist der Abstand zwischen aktuellem und mit Hilfe erreichbarem Entwicklungsstand – dort ist Lernen am wirksamsten.",
    difficulty: 2,
    page: 3,
  },
  {
    question_type: "multiple_choice",
    question: "Auf welchem Niveau nach Kohlberg begründet jemand sein Urteil mit universellen ethischen Prinzipien?",
    options: ["Präkonventionell", "Konventionell", "Postkonventionell", "Vorkonventionell-egozentrisch"],
    correct_index: 2,
    explanation: "Sozialvertrag und universelle ethische Prinzipien gehören zum postkonventionellen Niveau.",
    difficulty: 2,
    page: 6,
  },
  {
    question_type: "true_false",
    question: "Bei der Akkommodation wird ein bestehendes Schema an eine neue Erfahrung angepasst.",
    correct_bool: true,
    explanation: "Genau das unterscheidet sie von der Assimilation, bei der das Schema unverändert bleibt.",
    difficulty: 1,
    page: 2,
  },
  {
    question_type: "true_false",
    question: "Nach Erikson ist die Entwicklung mit dem Ende der Adoleszenz abgeschlossen.",
    correct_bool: false,
    explanation: "Erikson beschreibt acht Stufen bis ins hohe Alter (Ich-Integrität gegen Verzweiflung).",
    difficulty: 1,
    page: 5,
  },
  {
    question_type: "true_false",
    question: "Das desorganisierte Bindungsmuster (Typ D) wurde bereits von Ainsworth im Fremde-Situations-Test beschrieben.",
    correct_bool: false,
    explanation: "Ainsworth unterschied die Typen A, B und C. Typ D ergänzten Main und Solomon (1986).",
    difficulty: 3,
    page: 4,
  },
  {
    question_type: "true_false",
    question: "Für Kohlberg ist bei einem moralischen Dilemma die Begründung wichtiger als die Entscheidung selbst.",
    correct_bool: true,
    explanation: "Die Stufe ergibt sich aus der Art der Begründung, nicht aus dem Ja oder Nein.",
    difficulty: 2,
    page: 6,
  },
  {
    question_type: "cloze",
    question: "Das Einordnen neuer Erfahrungen in ein bestehendes Schema nennt Piaget ____.",
    correct_text: "Assimilation",
    explanation: "Assimilation = Einordnen; Akkommodation = Verändern des Schemas.",
    difficulty: 1,
    page: 2,
  },
  {
    question_type: "cloze",
    question: "Den Fremde-Situations-Test entwickelte Mary ____.",
    correct_text: "Ainsworth",
    accepted_answers: ["Mary Ainsworth"],
    explanation: "Ainsworth et al. (1978) unterschieden damit die Bindungsmuster A, B und C.",
    difficulty: 1,
    page: 4,
  },
  {
    question_type: "cloze",
    question: "Die an den Lernstand angepasste, schrittweise zurückgenommene Hilfestellung heißt ____.",
    correct_text: "Scaffolding",
    accepted_answers: ["Scaffold"],
    explanation: "Der Begriff stammt von Wood, Bruner und Ross (1976) und passt zu Wygotskis Zone der nächsten Entwicklung.",
    difficulty: 2,
    page: 3,
  },
  {
    question_type: "cloze",
    question: "Den Begriff der Entwicklungsaufgaben prägte Robert ____.",
    correct_text: "Havighurst",
    accepted_answers: ["Robert Havighurst"],
    explanation: "Havighurst (1948): Aufgaben entstehen aus Reifung, gesellschaftlichen Erwartungen und individuellen Zielen.",
    difficulty: 2,
    page: 6,
  },
];
