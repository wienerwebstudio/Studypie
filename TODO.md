# StudyPie – TODO

Fortschritt aller Phasen. Nach jeder Phase: `npm run build`, `npm run lint`, `npm test`, dann Commit.

## Phase 1 – Fundament
- [x] Projekt-Setup (Next.js App Router, TypeScript strict, Tailwind, UI-Kit im shadcn-Stil)
- [x] Design-System (Farben, Schriften, Dark Mode in Bordeaux)
- [x] Layout: Bottom-Navigation (Handy) + Sidebar (Desktop)
- [x] Maskottchen-SVGs (froh, stolz, schlafend, nachdenklich, traurig) + Logo
- [x] PWA: Manifest, Service Worker, Icons in allen Größen
- [x] Supabase-Migrationen für alle Tabellen + RLS überall
- [x] Auth: Login, Registrierung, Passwort vergessen / neu setzen

## Phase 2 – Fächer & Uploads
- [x] Fächer anlegen/bearbeiten/löschen (Farbe + Emoji)
- [x] Upload PDF, DOCX, PPTX, Bilder (direkt in Supabase Storage)
- [x] Textextraktion, OCR über Claude Vision für Bilder/gescannte Seiten
- [x] Abschnitte mit Seitenangabe, Embeddings in pgvector
- [x] Upload-Fortschritt und Status in der UI

## Phase 3 – KI-Generierung
- [x] Zusammenfassung, Karteikarten, Quizfragen pro Upload/Seitenbereich
- [x] Spezielle Kartentypen (Begriff↔Definition, Theorie↔Vertreter:in, Vergleich, Fallvignette)
- [x] Striktes JSON → zod → ein Wiederholungsversuch
- [x] Alles bearbeitbar, löschbar, manuell ergänzbar

## Phase 4 – KI-Chat „Pie“
- [x] Chat pro Fach mit RAG und Quellenangaben
- [x] Streaming, Markdown, gespeicherter Verlauf
- [x] Modi (Einfach erklären, Abfragen, Vergleichen, Zusammenfassen, Karteikarten)
- [x] Prompt Caching für den Dokumentkontext

## Phase 5 – Lernen
- [x] Karteikarten mit FSRS, Swipe-Gesten, Tastaturkürzel
- [x] Quiz-Modus mit sofortigem Feedback
- [x] Probeklausur mit Zeitlimit, Auswertung, „Fehler wiederholen“

## Phase 6 – Lernplan & Motivation
- [x] Lernplan aus Prüfungsdatum, verpasste Tage neu verteilen
- [x] Dashboard (Heute fällig, Streak, XP/Level, Fortschritt, Maskottchen)
- [x] Pomodoro-Timer im Pie-Design
- [x] Browser-Push-Erinnerungen (opt-in)

## Phase 7 – Kosten, Sicherheit, Datenschutz
- [x] Token-Protokoll, Monatslimit, Anzeige in den Einstellungen
- [x] Rate-Limiting auf API-Routen, Keys nur serverseitig
- [x] Account + alle Daten löschbar
- [x] Datenschutzseite

## Phase 8 – Feinschliff & Übergabe
- [ ] Leere Zustände, Ladezustände, Fehlermeldungen mit Maskottchen
- [ ] Seed-Skript „Entwicklungspsychologie“
- [ ] Tests: FSRS, JSON-Parsing, Lernplan, RLS
- [ ] README.md (Setup bis Netlify-Deploy)
- [ ] Finaler Check: build, lint, tests, Durchklicken
