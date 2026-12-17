# Entscheidungen (DECISIONS.md)

Hier steht, was ich beim Bauen von StudyPie selbst entschieden habe – und warum.
Neueste Einträge stehen jeweils am Ende des Abschnitts.

## Allgemein

| Thema | Entscheidung | Begründung |
|---|---|---|
| Keys | Platzhalter in `.env.local`, App zeigt ohne Konfiguration eine Einrichtungsseite (`/setup`) | Es wurden keine Keys übergeben. So bricht nichts, und der erste Start erklärt sich selbst. |
| Next.js-Version | Next.js 16 (App Router, Turbopack), `src/proxy.ts` statt `middleware.ts` | Aktueller Stand; `middleware` ist in Next 16 in `proxy` umbenannt. |
| Rendering-Modell | `cacheComponents: false`, alle App-Seiten `force-dynamic` | Jede Seite ist nutzerspezifisch (Session-Cookie). Statisches Vorrendern wäre hier ein Sicherheitsrisiko und bringt nichts. |
| UI-Kit | Komponenten im shadcn/ui-Stil **von Hand** angelegt (`src/components/ui`, Radix + cva + tailwind-merge) statt über die shadcn-CLI | Gleiches Ergebnis (kopierter, anpassbarer Code), aber direkt im StudyPie-Design und ohne CLI-/Registry-Abhängigkeit. |
| Schriften | Quicksand + Inter über `@fontsource-variable/*` (selbst gehostet) | Keine Anfrage an Google Fonts → DSGVO-freundlich und der Build braucht kein Netz. |
| Tailwind | Tailwind CSS 4 mit `@theme` + CSS-Variablen in `globals.css` | Die Farben sind gleichzeitig Tailwind-Klassen (`bg-pie-rose`) und CSS-Variablen (`var(--pie-rose)`). |
| Dark Mode | Klasse `.dark` auf `<html>`, Einstellung im Profil + `localStorage`, Inline-Skript gegen Aufblitzen | „System / Hell / Dunkel“ wählbar; Bordeaux-Töne, Kontraste nach WCAG AA gewählt (Text auf Hintergrund ≥ 4.5:1). |
| Pink als Akzent | `#F472B6` wird nur für Flächen, Rahmen, Icons und große Schrift verwendet, nie für Fließtext auf Weiß | Pink auf Weiß erreicht nur ~2.6:1 Kontrast – für Text nicht barrierefrei. |
| Maskottchen | Eigenes SVG „Pie“ (`src/components/mascot/pie-mascot.tsx`), 5 Stimmungen: froh, stolz, schlafend, nachdenklich + **traurig** (für Fehler) | Komplett eigene Pfade, keine fremden Figuren. Icons werden per `npm run icons` aus demselben SVG erzeugt. |
| PWA | Eigener, kleiner Service Worker (`public/sw.js`) statt `next-pwa` | Volle Kontrolle; es werden bewusst **keine** persönlichen Daten gecacht (nur Offline-Seite, Icons, statische Assets). |
| URLs | Deutsche Pfade (`/faecher`, `/lernen`, `/einstellungen` …) | Passt zur Zielgruppe und zur Sprache der App. |

## Datenbank & Sicherheit

| Thema | Entscheidung | Begründung |
|---|---|---|
| Schema | Eine Migration für alle Tabellen inkl. späterer Features (Plan, Push, Verbrauch, Rate-Limits) | So muss später nichts „nachgezogen“ werden. |
| RLS | Auf **allen** 17 Tabellen aktiv; `anon` hat keinerlei Rechte; Rechte für `authenticated` explizit per `GRANT` | Unabhängig von Supabase-Standardrechten. Zusätzlich prüfen `owns_*()`-Funktionen, dass niemand Zeilen an fremde Fächer/Dokumente hängt. |
| `ai_usage` | Nur `SELECT` + `INSERT` | Das Verbrauchsprotokoll darf nicht manipulierbar sein, sonst wäre das Monatslimit wirkungslos. |
| Rate-Limiting | In Postgres (`check_rate_limit()`), Tabelle ohne Policies/Grants | Netlify-Funktionen haben keinen gemeinsamen Speicher; die Datenbank ist die einzige verlässliche Stelle – ohne zusätzlichen Dienst (Redis). |
| Enums | `text` + `CHECK` statt Postgres-Enums | Leichter erweiterbar. |
| Auth | Server Actions (Cookies werden serverseitig gesetzt), `/auth/callback` (PKCE) **und** `/auth/confirm` (token_hash) | Funktioniert mit den Standard-Mails von Supabase und mit angepassten Vorlagen. |
| RLS-Tests | Vitest + PGlite (echtes Postgres als WebAssembly) mit einem kleinen Supabase-Nachbau (`tests/helpers/db.ts`) | Die Original-Migrationen werden eingespielt und die Policies real geprüft – ohne Docker und ohne Supabase-Projekt. |

## Uploads & Textextraktion (Phase 2)

| Thema | Entscheidung | Begründung |
|---|---|---|
| Wo wird extrahiert? | **Im Browser** (pdf.js, mammoth, JSZip); der Server bekommt nur den fertigen Text | Netlify-Funktionen haben ein Zeitlimit und ein Größenlimit (~6 MB) für Anfragen. Große Skripten würden serverseitig scheitern. Im Browser gibt es außerdem einen echten Fortschritt („Seite 12 von 80“). |
| Datei-Upload | Direkt vom Browser in Supabase Storage (privater Bucket, Ordner = User-ID, per RLS geschützt) | Kein Umweg über die Serverfunktion, Fortschrittsanzeige per XHR. |
| Gescannte PDFs | Seiten mit < 40 Zeichen Text werden gerendert und einzeln an Claude Vision geschickt (max. 400 Seiten pro Datei) | Erkennt gemischte PDFs (teils Text, teils Scan) seitengenau; jede Anfrage bleibt kurz. |
| OCR-Modell | `claude-haiku-5-5` (über `CLAUDE_MODEL_OCR` änderbar) | „Kleine Aufgabe“ mit hohem Volumen: ~20× günstiger als Sonnet bei sehr guter Texterkennung. |
| Seitenangaben | PDF: Seite, PPTX: Folie, DOCX/Text: „Abschnitt n“ | Word kennt keine festen Seiten – eine erfundene Seitenzahl wäre irreführend. |
| Abschnitte | ~1600 Zeichen Ziel, 2400 Maximum, Überschriften-Erkennung, ein Satz Überlappung | Guter Kompromiss für Suche und Zitierbarkeit; getestet in `tests/extract.test.ts`. |
| Embeddings | **Voyage AI** (`voyage-3.5`, 1024 Dimensionen), optional | Anthropic bietet keine eigenen Embeddings an und empfiehlt Voyage; sehr gut für Deutsch, großzügiges Gratis-Kontingent. Es ist aber ein 5. Key – deshalb **optional**. |
| Suche ohne Embeddings | Hybride Suche `match_chunks`: Vektor **und** deutsche Postgres-Volltextsuche, per Reciprocal Rank Fusion gemischt | Ohne `VOYAGE_API_KEY` läuft alles über die Volltextsuche – StudyPie funktioniert also schon mit den vier Pflicht-Keys. Mit Key wird die Suche „sinngemäß“ besser. |
| Abbruch | Bleibt eine Verarbeitung hängen (Tab geschlossen), kann sie in der Liste mit ↻ neu gestartet werden | Die Datei liegt schon im Storage und wird von dort erneut gelesen. |

## KI-Generierung (Phase 3)

| Thema | Entscheidung | Begründung |
|---|---|---|
| Modelle | `claude-sonnet-5-5` für Zusammenfassungen, Karten, Quiz; `claude-haiku-5-5` für OCR und Chat-Titel | Wie vorgegeben. Per Umgebungsvariable änderbar. |
| Denken/Effort | Kein `thinking`-Parameter (Sonnet 5.5 denkt adaptiv), `output_config.effort`: `medium` für Generierung, `low` für Chat und OCR | Aktuelle API: `budget_tokens`, `temperature` und abgeschaltetes Denken werden von Sonnet 5.5 abgelehnt. |
| Ausweichmodell | Für Sonnet ist das serverseitige Fallback aktiv (`fallbacks: "default"`, Beta `server-side-fallback-2026-07-01`) | Psychotherapie-Inhalte (Fallvignetten, Suizidalität, Trauma) können Sicherheitsfilter fälschlich auslösen. Dann übernimmt automatisch das von Anthropic empfohlene Ersatzmodell. Haiku unterstützt das nicht; dort wird eine Ablehnung freundlich gemeldet. |
| Striktes JSON | Drei Stufen: (1) `output_config.format` mit JSON-Schema, (2) zod-Prüfung mit strengeren Regeln, (3) **ein** erneuter Versuch mit der konkreten Fehlerbeschreibung | Genau wie gefordert. Zusätzlich werden nach zwei Fehlversuchen einzelne gültige Karten/Fragen gerettet, statt alles zu verwerfen. Getestet in `tests/ai-json.test.ts`. |
| Arbeitspakete | Lange Unterlagen werden in Pakete von ~9.000 Tokens geteilt (bevorzugt an Kapitelgrenzen); der Browser ruft sie nacheinander ab | Jede Anfrage bleibt kurz (kein Server-Timeout), der Fortschritt ist sichtbar, und ein Abbruch verliert nichts. |
| Prompt Caching (Generierung) | Systemprompt + Unterlagen-Ausschnitt sind der gecachte Präfix; die Aufgabe steht in der User-Nachricht | Zusammenfassung, Karten und Quiz zum selben Ausschnitt zahlen den Text nur einmal voll, danach ~10 %. |
| Dubletten | Vorhandene Karten-Vorderseiten/Fragen der Unterlage werden im Prompt als „nicht wiederholen“ mitgegeben | So kann man gefahrlos „noch mehr erzeugen“. |
| Antwortformat der Route | NDJSON-Stream mit Lebenszeichen | Hält die Verbindung offen, solange Claude arbeitet. |

## Chat „Pie“ (Phase 4)

| Thema | Entscheidung | Begründung |
|---|---|---|
| Kontext-Strategie | **Kleines Fach** (≤ ~45.000 Tokens): alle Abschnitte stehen nummeriert im gecachten System-Block. **Großes Fach**: Unterlagenliste + Zusammenfassungen sind gecacht, die 8 besten Abschnitte kommen per hybrider Suche zur Frage dazu | Bei kleinen Fächern ist „alles im Kontext“ genauer als jede Suche und dank Prompt Caching ab der zweiten Frage ~90 % günstiger. Bei großen Fächern bleibt die Anfrage schlank. |
| Prompt Caching (Chat) | Breakpoints: (1) Systemprompt + Fach-Kontext, (2) Ende des bisherigen Verlaufs. Das Verlaufsfenster springt nur in 8er-Schritten | Der Präfix bleibt Byte für Byte gleich; der Verlauf wächst nur hinten an. |
| Modi | Als Betreiber-Hinweis **nach** der Nutzernachricht (`role: "system"` in `messages`) | Ein Moduswechsel verändert den gecachten Präfix nicht. Für Modelle ohne diese Funktion wird der Hinweis an die Nachricht angehängt. |
| Quellen | Pie zitiert mit `[n]`; gespeichert und angezeigt werden nur die tatsächlich zitierten Quellen (Titel, Seite, Auszug) | Nachvollziehbar, ohne den Verlauf mit Volltext aufzublähen. Nicht existierende Nummern werden verworfen. |
| „Nicht in den Unterlagen“ | Der Systemprompt verlangt, das früh und klar zu sagen; Allgemeinwissen wird als solches gekennzeichnet | Wie gefordert – und sie weiß immer, worauf sie sich für die Prüfung verlassen kann. |
| „Mach Karteikarten daraus“ | Strukturierte Ausgabe (gleiche JSON→zod→Retry-Logik), Vorschau im Chat, Auswahl per Häkchen, dann „ins Lernset übernehmen“ | Sie entscheidet, was ins Lernset kommt; doppeltes Übernehmen ist ausgeschlossen. |
| Chat-Titel | Haiku vergibt nach der ersten Nachricht einen kurzen Titel (parallel zur Antwort) | Typische „kleine Aufgabe“; bei Fehlern wird die erste Nachricht gekürzt verwendet. |
| Streaming | NDJSON über `fetch` + `ReadableStream`; Stopp-Knopf bricht die Anfrage wirklich ab | Kein zusätzliches SDK im Browser nötig; der API-Key bleibt auf dem Server. |

## Lernen (Phase 5)

| Thema | Entscheidung | Begründung |
|---|---|---|
| ts-fsrs-Version | `ts-fsrs` 5.4 (FSRS-6-Parameter) statt 6.x | Version 6 verlangt Node ≥ 24 und hat eine neue, asynchrone API. 5.4 ist stabil, läuft auf Node 22 (Netlify-Standard) und im Browser. |
| FSRS-Einstellungen | Ziel-Erinnerungsquote 90 %, Lernschritte aktiv, Maximalintervall 365 Tage (strikt gekappt), leichte Zufallsstreuung | 90 % ist der empfohlene Standard; ein Jahr reicht fürs Studium. |
| Wer rechnet? | Der **Server** berechnet den neuen Kartenzustand (`/api/review`); der Browser rechnet nur für die Vorschau auf den Knöpfen und die Warteschlange mit | Der Lernfortschritt ist nicht manipulierbar und bleibt konsistent, die Oberfläche reagiert trotzdem sofort. |
| Sitzung | Erst alle fälligen Wiederholungen (älteste zuerst, max. 100), dann neue Karten bis zum Tagesziel (Einstellung, Standard 20). Karten mit kurzer Fälligkeit (< 20 Min.) kommen in derselben Runde wieder | Entspricht dem üblichen Anki-Ablauf. |
| Swipe-Gesten | Waagrecht: ← Nochmal, → Gut. „Schwer“ und „Leicht“ über die Knöpfe | Senkrechte Wischgesten würden mit dem Scrollen langer Antworten kollidieren. |
| Tastatur | Leertaste/Enter = umdrehen bzw. „Gut“, 1–4 = Bewertung, ←/→ = Nochmal/Gut | Schnelles Lernen am Laptop ohne Maus. |
| „Frei üben“ | Zufällige Karten ohne Einfluss auf die Planung (nur gewusst/nicht gewusst) | Zum Weiterlernen, wenn nichts fällig ist – ohne den FSRS-Rhythmus zu stören. |
| Quiz-Auswahl | „Klug gemischt“: zuerst nie beantwortete Fragen, dann die mit der schlechtesten Quote | So wird automatisch das geübt, was noch nicht sitzt. |
| Lückentext | Vergleich ohne Groß/Klein, Umlaut-Schreibweise, Artikel und Satzzeichen; ein Tippfehler wird bei längeren Wörtern toleriert | Niemand soll an „Ainswort“ statt „Ainsworth“ scheitern – es gibt dann aber einen Hinweis auf die Schreibweise. |
| Probeklausur | Zufällige Fragen, Countdown ab Server-Startzeit (übersteht Neuladen), automatische Abgabe bei 0, offene Fragen zählen als falsch, Note nach 50 %-Schlüssel als Orientierung | Prüfungsnah, aber ehrlich als „kein offizieller Notenschlüssel“ gekennzeichnet. |
| XP | Werden ausschließlich auf dem Server berechnet (Karte 2 XP, „Nochmal“ 1 XP, Quiz richtig 3 / falsch 1, Klausur +20) | Auch Fehler geben ein bisschen XP – Dranbleiben soll belohnt werden. |

## Lernplan & Motivation (Phase 6)

| Thema | Entscheidung | Begründung |
|---|---|---|
| Lerneinheiten | Pro Unterlage: lesen → Karten (in 20er-Paketen) → Quiz, in Upload-Reihenfolge | Erst verstehen, dann einprägen, dann prüfen – und der Plan folgt der Reihenfolge der Vorlesung. |
| Verteilung | Gleichmäßig über alle Tage bis zum Tag vor der Prüfung; der Prüfungstag bleibt frei | Kein Stapeln am Anfang oder Ende. |
| Endspurt | Ab 5 Tagen Vorlauf: Probeklausur zwei Tage vorher + Fehlerwiederholung, am Vortag nur lockere Wiederholung; ab 8 Tagen ein zusätzlicher Wiederholungstag | Neuer Stoff ist vor dem Endspurt fertig. |
| Verpasste Tage | Beim Öffnen von Dashboard/Lernplan wird alles Offene ab heute neu verteilt (Reihenfolge bleibt, Erledigtes bleibt, Endspurt bleibt an seinem Tag) | „Kein Stress – du bist wieder im Plan“ statt roter Überfällig-Listen. |
| Tagespensum | „Minuten pro Tag“ je Fach ist ein Zielwert; passt der Stoff nicht hinein, wird trotzdem alles eingeplant und freundlich darauf hingewiesen | Ein Plan, der Stoff weglässt, hilft bei der Prüfung nicht. |
| Streak | Zählt Kalendertage in der Zeitzone der Nutzerin (Standard Europe/Vienna); atomar in Postgres verbucht | Kein Verrutschen um Mitternacht oder bei Sommerzeit. |
| Level | Gesamt-XP für Level L = 50·L·(L−1) (100, 300, 600 …), dazu Titel von „Krümelchen“ bis „Pie-Königin“ | Am Anfang schnelle Erfolge, später gemächlicher. |
| Maskottchen | Stimmung und Text ergeben sich aus Fälligem, Streak, Pause und Prüfungsnähe (`src/lib/motivation.ts`) – nach längerer Pause schläft Pie, macht aber nie Vorwürfe | Motivierend, nie beschämend. |
| Pomodoro | Kuchen-Timer (die Füllung wird „aufgegessen“), Zustand in `localStorage`, Zeit wird aus dem Endzeitpunkt berechnet | Läuft korrekt weiter, auch wenn der Tab im Hintergrund gedrosselt oder neu geladen wird. |
| Push | Web-Push mit VAPID (`web-push`), Opt-in in den Einstellungen, stündlicher Netlify-Job → `/api/cron/reminders` (mit `CRON_SECRET`) | Höchstens eine Erinnerung pro Tag zur gewählten Stunde und nur, wenn noch nicht gelernt wurde. Ohne VAPID-Schlüssel ist die Funktion sauber deaktiviert. |

## Kosten, Sicherheit, Datenschutz (Phase 7)

| Thema | Entscheidung | Begründung |
|---|---|---|
| Verbrauchsprotokoll | Jede Claude- und Embedding-Anfrage schreibt eine Zeile in `ai_usage` (Funktion, Modell, Input/Output/Cache-Tokens, geschätzte Kosten) | Transparenz in den Einstellungen; Grundlage fürs Limit. |
| Monatslimit | In **Tokens** (Standard 5 Mio.), einstellbar; die Anzeige zeigt zusätzlich die geschätzten Kosten in US-Dollar. Vor jeder KI-Anfrage wird geprüft – ist das Limit erreicht, kommt eine freundliche Meldung statt einer Anfrage | Wie gefordert tokenbasiert; der Dollar-Wert macht es greifbar. Lernen und Quiz funktionieren ohne KI weiter. |
| Abrechnungsmonat | Kalendermonat in UTC | Einfach und eindeutig; ein paar Stunden Verschiebung zur Ortszeit sind hier unerheblich. |
| Rate-Limits | Pro Nutzerin und Route-Gruppe (Chat 40/10 Min., Generierung 30/10 Min., OCR 400/h, Schreibzugriffe 600/10 Min., Konto 5/h) | Schutz vor Schleifen/Missbrauch, ohne normales Lernen zu bremsen. |
| API-Keys | Nur in `src/lib/env.server.ts` gelesen (`server-only`); ein Test prüft, dass kein Client-Code darauf zugreift | Ein versehentlicher Import bricht schon den Build. |
| Content-Security-Policy | Skripte/Verbindungen nur von der eigenen Adresse und dem eigenen Supabase-Projekt; `frame-ancestors 'none'` | Begrenzt die Folgen von XSS. `'unsafe-inline'` für Skripte ist nötig, weil Next.js Inline-Skripte ohne Nonce ausliefert. |
| Konto löschen | Server Action mit Bestätigungswort: erst alle Dateien im Storage, dann der Auth-User – Postgres löscht alles Übrige per `ON DELETE CASCADE` (inkl. Embeddings) | Ein Test stellt sicher, dass wirklich jede Tabelle kaskadierend am User hängt. |
| Datenexport | `/api/export` liefert alle eigenen Daten als JSON (DSGVO Art. 20) | War nicht verlangt, gehört aber zu einer ehrlichen Datenschutzseite. |
| Datenschutzseite | Kurz, verständlich, ohne Tracking-Versprechen, die nicht stimmen: nennt Supabase (EU), Netlify, Anthropic (Verarbeitung ggf. in den USA) und optional Voyage | Name/Kontakt der verantwortlichen Person kommen aus `NEXT_PUBLIC_OPERATOR_NAME` / `NEXT_PUBLIC_OPERATOR_CONTACT`. |

## Feinschliff & Übergabe (Phase 8)

| Thema | Entscheidung | Begründung |
|---|---|---|
| Seed | `npm run seed -- <email> [passwort]` legt das Demo-Fach im **bestehenden** Konto an (oder erstellt das Konto, wenn ein Passwort mitgegeben wird); erneutes Ausführen ersetzt nur das Demo-Fach | Eigene Fächer bleiben unberührt. Die Demo-Texte sind eigens geschrieben und werden von einem Test gegen dieselben Schemas geprüft wie KI-Inhalte. |
| Demo-Skript | Als „Unterlage“ mit 6 Seiten Text (ohne Datei) | So funktionieren Chat, Suche und Quellenangaben sofort – auch ohne Upload. |
| Tests | 214 Tests mit Vitest: FSRS, JSON-Parsing/Retry, Lernplan, RLS-Policies (echtes Postgres über PGlite), Extraktion, Quiz, Chat-Kontext, Sicherheit, Seed-Daten | Alle geforderten Bereiche und einige mehr; laufen ohne Netz und ohne Docker in wenigen Sekunden. |
| Durchklick-Test | Die gebaute App wurde lokal gegen einen Test-Nachbau des Backends geprüft (Auth, Datenbank-API, Storage und eine Claude-Attrappe; Datenbank = PGlite mit den Original-Migrationen): 22 Abläufe von Registrierung über Upload, Erzeugen, Lernen, Quiz, Klausur, Chat, Lernplan, Timer, Einstellungen, Export bis Konto löschen – ohne Konsolen- oder HTTP-Fehler, dazu ein Überlauf-Check auf 4 Bildschirmbreiten | Ohne echte Keys und ohne Docker war das der realistischste mögliche Test. Er hat mehrere echte Fehler gefunden (siehe unten). |
| Grenzen dieses Tests | **Nicht** gegen die echten Dienste geprüft: die Claude-API selbst (Antwortqualität, Annahme aller Parameter), echtes Supabase (Auth-Mails, Storage-Limits) und Netlify (Deploy, Zeitlimits, geplanter Job), Web-Push auf echten Geräten | Dafür braucht es die Keys/Accounts. Die Anfragen an Claude entsprechen den SDK-Typen; für den Fall, dass die API das JSON-Schema ablehnt, gibt es einen automatischen zweiten Versuch ohne Schema. |
| Im Durchklick-Test gefundene und behobene Fehler | (1) Nach einer Lernrunde ersetzte ein Neuladen der Daten die Erfolgsanzeige durch „nichts fällig“. (2) Auf dem Handy liefen Karten im Dashboard über den Rand. (3) Das Seed-Skript mischte Zeilen mit unterschiedlichen Spalten (die Supabase-API setzt fehlende Werte dann auf NULL). (4) Doppelter „Lernplan erstellen“-Knopf. (5) Satzgrenzen nach Jahreszahlen wurden beim Zerlegen nicht erkannt (durch Unit-Test gefunden). | – |
