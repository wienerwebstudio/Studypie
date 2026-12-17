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
