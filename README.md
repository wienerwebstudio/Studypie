# StudyPie 🥧

Deine persönliche KI-Lernplattform: Unterlagen hochladen, von **Pie** zusammenfassen lassen, mit Karteikarten und Quiz lernen, Fragen stellen – mit Quellenangabe aus deinen eigenen Skripten.

Gebaut für das Studium der Psychotherapiewissenschaft: viel Lesestoff, Theorien, Fachbegriffe, Autor:innen, Modelle und Fallvignetten.

---

## Was StudyPie kann

| Bereich | Funktionen |
|---|---|
| **Fächer & Unterlagen** | Fächer mit Farbe, Emoji und Prüfungstermin · Upload von PDF, Word (.docx), PowerPoint (.pptx), Bildern und Text · Texterkennung für Scans und Fotos über Claude Vision · Fortschrittsanzeige |
| **KI-Lernmaterial** | Zusammenfassungen, Karteikarten und Quizfragen pro Unterlage, Kapitel oder Seitenbereich – immer mit Seitenangabe · Kartentypen: Begriff ↔ Definition, Theorie ↔ Vertreter:in, Konzeptvergleich, Fallvignette · alles bearbeitbar, löschbar, manuell ergänzbar |
| **Chat „Pie“** | Fragen zu deinen Unterlagen mit Quellen `[1]` · sagt klar, wenn etwas nicht in den Unterlagen steht · Modi: *Erklär's mir einfach*, *Frag mich ab*, *Vergleiche zwei Theorien*, *Hilf mir beim Zusammenfassen*, *Mach Karteikarten daraus* |
| **Lernen** | Karteikarten mit FSRS (Nochmal/Schwer/Gut/Leicht), Wischgesten am Handy, Tastaturkürzel am Laptop · Quiz mit Sofort-Feedback · Probeklausur mit Zeitlimit, Auswertung und „Fehler wiederholen“ |
| **Plan & Motivation** | Lernplan bis zur Prüfung, verpasste Tage werden neu verteilt · Dashboard mit „Heute fällig“, Streak, XP/Level · Pomodoro-Timer · Push-Erinnerungen (freiwillig) |
| **Kosten & Datenschutz** | Token-Verbrauch je Anfrage, einstellbares Monatslimit · Daten in der EU (Supabase) · Export und vollständiges Löschen des Kontos |

Die App ist eine **PWA**: Am Handy im Browser öffnen und „Zum Home-Bildschirm hinzufügen“ – dann fühlt sie sich wie eine normale App an.

---

## Voraussetzungen

- **Node.js 22** oder neuer (`node -v`)
- ein kostenloses **Supabase**-Konto – [supabase.com](https://supabase.com)
- ein **Anthropic**-Konto mit API-Key – [console.anthropic.com](https://console.anthropic.com)
- ein **Netlify**-Konto fürs Veröffentlichen – [netlify.com](https://www.netlify.com)
- optional: **Voyage AI** für eine bessere, sinngemäße Suche – [voyageai.com](https://www.voyageai.com)

---

## Einrichtung Schritt für Schritt

### 1. Projekt installieren

```bash
npm install
cp .env.example .env.local
```

### 2. Supabase-Projekt anlegen

1. Auf [supabase.com](https://supabase.com) **New project** wählen.
2. **Region: eine EU-Region** auswählen, z. B. *Central EU (Frankfurt)* – wichtig für den Datenschutz.
3. Ein Datenbank-Passwort vergeben und warten, bis das Projekt bereit ist.

### 3. Migrationen einspielen

Die Datenbank wird über vier SQL-Dateien in `supabase/migrations/` eingerichtet (Tabellen, Row Level Security, Funktionen, Speicher für Dateien).

**Variante A – im Browser (am einfachsten):**
Im Supabase-Dashboard **SQL Editor** öffnen und die vier Dateien **in dieser Reihenfolge** nacheinander hineinkopieren und jeweils mit **Run** ausführen:

1. `20261217000001_init_schema.sql`
2. `20261217000002_rls.sql`
3. `20261217000003_functions.sql`
4. `20261217000004_storage.sql`

**Variante B – mit der Supabase-CLI:**

```bash
npx supabase login
npx supabase init                      # nur beim ersten Mal; der Ordner supabase/migrations bleibt erhalten
npx supabase link --project-ref <deine-projekt-ref>
npx supabase db push
```

Danach gibt es unter **Table Editor** 17 Tabellen und unter **Storage** den privaten Bucket `documents`.

### 4. Anmeldung in Supabase einstellen

Unter **Authentication → URL Configuration**:

- **Site URL:** `http://localhost:3000` (später durch deine Netlify-Adresse ersetzen)
- **Redirect URLs:** `http://localhost:3000/**` und später zusätzlich `https://deine-seite.netlify.app/**`

Standardmäßig schickt Supabase nach der Registrierung eine Bestätigungs-Mail. Den Link bitte **im selben Browser** öffnen, in dem du dich registriert hast.

<details>
<summary>Optional: Links, die auch auf einem anderen Gerät funktionieren</summary>

Unter **Authentication → Emails** kannst du in den Vorlagen den Link ersetzen:

- *Confirm signup:* `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
- *Reset password:* `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`

</details>

### 5. Keys eintragen

Öffne `.env.local` und trage die Werte ein. Die Supabase-Werte findest du unter **Project Settings → API** (bzw. **API Keys**).

| Variable | Woher? | Pflicht |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → *Project URL* | ✅ |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → *anon / publishable key* | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → *service_role / secret key* – **geheim halten!** | ✅ |
| `ANTHROPIC_API_KEY` | Anthropic Console → *API Keys* – **geheim halten!** | ✅ |
| `NEXT_PUBLIC_SITE_URL` | lokal `http://localhost:3000`, live deine Netlify-Adresse | ✅ |
| `VOYAGE_API_KEY` | Voyage AI – für sinngemäße Suche (ohne Key: Volltextsuche) | optional |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET` | für Push-Erinnerungen, siehe unten | optional |
| `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_OPERATOR_CONTACT` | Name und Kontakt für die Datenschutzseite | empfohlen |

> **Wichtig:** `.env.local` wird nie ins Git eingecheckt. Alles ohne `NEXT_PUBLIC_` bleibt auf dem Server und landet nie im Browser.

### 6. Lokal starten

```bash
npm run dev
```

Öffne [http://localhost:3000](http://localhost:3000), klick auf **Jetzt registrieren** und leg dein Konto an.

Fehlt noch ein Key, zeigt StudyPie statt einer Fehlermeldung eine Einrichtungsseite – einfach die fehlenden Werte nachtragen und den Server neu starten.

### 7. Beispielfach zum Ausprobieren (optional)

```bash
npm run seed -- deine@email.at
```

Das legt im Konto mit dieser E-Mail das Fach **Entwicklungspsychologie** an – mit Demo-Skript, Zusammenfassung, 24 Karteikarten, 14 Quizfragen und einem Lernplan. So kannst du sofort alles ausprobieren. Das Demo-Fach lässt sich wie jedes andere Fach löschen; erneutes Ausführen ersetzt es.

### 8. Auf Netlify veröffentlichen

1. Das Projekt in ein GitHub-Repository pushen (falls noch nicht geschehen).
2. Bei Netlify **Add new project → Import an existing project** wählen und das Repository verbinden. Die Build-Einstellungen kommen aus `netlify.toml` (Build: `npm run build`); Netlify erkennt Next.js automatisch.
3. Unter **Project configuration → Environment variables** dieselben Variablen wie in `.env.local` anlegen. `NEXT_PUBLIC_SITE_URL` auf die Netlify-Adresse setzen, z. B. `https://studypie-xyz.netlify.app`.
4. **Deploy** klicken.
5. In Supabase (Schritt 4) die **Site URL** auf die Netlify-Adresse ändern und sie zu den **Redirect URLs** hinzufügen (`https://…netlify.app/**`).

### 9. Registrierung schließen (empfohlen)

StudyPie ist für eine Person gedacht. Sobald das Konto angelegt ist: In Supabase unter **Authentication → Sign In / Providers** die Option **„Allow new users to sign up“** ausschalten. Dann kann sich niemand sonst registrieren.

---

## Optionale Extras

### Push-Erinnerungen

```bash
npm run vapid
```

Die ausgegebenen drei Zeilen in `.env.local` **und** bei Netlify eintragen. Zusätzlich `CRON_SECRET` auf eine lange zufällige Zeichenkette setzen (z. B. `openssl rand -hex 32`). Netlify ruft dann stündlich die Erinnerungs-Funktion auf (`netlify/functions/reminders.mts`). In der App unter **Einstellungen → Erinnerungen** einschalten und die Uhrzeit wählen.

Am iPhone funktionieren Push-Nachrichten nur, wenn StudyPie über „Teilen → Zum Home-Bildschirm“ installiert wurde.

### Bessere Suche mit Embeddings

Mit einem `VOYAGE_API_KEY` findet Pie auch Stellen, die *sinngemäß* passen (nicht nur wörtlich). Nach dem Eintragen einfach bei schon hochgeladenen Unterlagen nichts weiter tun – neue Uploads bekommen automatisch Embeddings. Für bestehende Unterlagen: Datei löschen und neu hochladen.

### App-Icons neu erzeugen

Das Maskottchen liegt als SVG-Komponente in `src/components/mascot/pie-mascot.tsx`. Nach Änderungen:

```bash
npm run icons
```

---

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver auf Port 3000 |
| `npm run build` / `npm start` | Produktions-Build erstellen / starten |
| `npm run lint` | Code prüfen (ESLint) |
| `npm run typecheck` | TypeScript prüfen |
| `npm test` | Tests ausführen (Vitest) |
| `npm run seed -- <email> [passwort]` | Beispielfach anlegen |
| `npm run vapid` | Schlüssel für Push-Erinnerungen erzeugen |
| `npm run icons` | PWA-Icons aus dem Maskottchen erzeugen |

---

## Was kostet das?

- **Supabase** und **Netlify**: Für eine Person reichen die kostenlosen Tarife in der Regel aus.
- **Claude (Anthropic)**: nach Verbrauch. Als grobe Orientierung (Listenpreise, Stand Ende 2026):
  - ein 30-seitiges Skript komplett aufbereiten (Zusammenfassung, Karten, Quiz): etwa 5–15 Cent
  - eine Chat-Frage: deutlich unter einem Cent (dank Prompt Caching)
  - Texterkennung: unter 0,1 Cent pro gescannter Seite
- In **Einstellungen → KI-Verbrauch** siehst du Tokens und geschätzte Kosten des laufenden Monats und kannst ein **Monatslimit** setzen. Ist es erreicht, pausieren die KI-Funktionen; Karten lernen und Quiz gehen weiter.

Zusätzlich lohnt es sich, in der Anthropic Console ein Ausgabenlimit zu setzen.

---

## Wenn etwas nicht klappt

| Problem | Lösung |
|---|---|
| Es erscheint die Seite „StudyPie braucht noch seine Zutaten“ | Supabase-URL oder anon key fehlen in `.env.local` (bzw. bei Netlify). Eintragen und neu starten/deployen. |
| „Profil konnte nicht geladen werden“ | Die Migrationen wurden noch nicht (vollständig) eingespielt – siehe Schritt 3. |
| Bestätigungs-Mail kommt nicht | Spam-Ordner prüfen. Supabase verschickt im kostenlosen Tarif nur wenige Mails pro Stunde; für den Alltag unter **Authentication → Emails → SMTP** einen eigenen Mailversand eintragen. |
| „Pie ist noch nicht mit Claude verbunden“ | `ANTHROPIC_API_KEY` fehlt oder ist falsch. |
| Upload bleibt bei „Wird verarbeitet“ hängen | Der Tab wurde während der Verarbeitung geschlossen. In der Liste auf ↻ klicken – die Datei wird erneut gelesen. |
| „Monatslimit erreicht“ | In **Einstellungen → KI-Verbrauch** das Limit erhöhen. |
| Konto löschen funktioniert nicht | `SUPABASE_SERVICE_ROLE_KEY` fehlt auf dem Server. |
| Nach dem Deploy landet der Login auf `localhost` | `NEXT_PUBLIC_SITE_URL` bei Netlify und die **Site URL** in Supabase auf die Netlify-Adresse setzen, dann neu deployen. |

---

## Technik in Kürze

- **Next.js 16** (App Router, TypeScript strict), **Tailwind CSS 4**, UI-Komponenten im shadcn/ui-Stil
- **Supabase**: Auth (E-Mail + Passwort), Postgres mit Row Level Security auf allen Tabellen, Storage, pgvector
- **Claude API**: `claude-sonnet-5-5` für Chat und Generierung, `claude-haiku-5-5` für Texterkennung und kleine Aufgaben
- **ts-fsrs** für Spaced Repetition, **zod** für Validierung, **Vitest** für Tests

```
src/
  app/                 Seiten und API-Routen
    (auth)/            Login, Registrierung, Passwort vergessen
    (app)/             Dashboard, Fächer, Lernen, Chat, Plan, Timer, Einstellungen
    api/               Chat, Generierung, Texterkennung, Uploads, Quiz, Push, Export
  components/          Oberfläche (ui/, mascot/, chat/, learn/, documents/ …)
  lib/                 Logik: ai/ (Claude, Prompts, Schemas), extract/ (Textextraktion),
                       fsrs.ts, quiz.ts, plan.ts, gamification.ts, supabase/ …
supabase/migrations/   Datenbank-Schema, RLS, Funktionen, Storage
scripts/               Seed, Icons, VAPID-Schlüssel
tests/                 FSRS, JSON-Parsing, Lernplan, RLS-Policies, Sicherheit u. a.
netlify/functions/     Stündlicher Erinnerungs-Job
```

Warum etwas so gebaut ist, steht in [`DECISIONS.md`](./DECISIONS.md).

---

## Datenschutz

- Datenbank und Dateien liegen im gewählten Supabase-Projekt (EU-Region).
- Für KI-Funktionen werden Textauszüge bzw. Seitenbilder an Anthropic gesendet; die Verarbeitung kann außerhalb der EU stattfinden.
- Kein Tracking, keine Werbung, nur technisch notwendige Cookies.
- Unter **Einstellungen → Daten & Konto** lassen sich alle Daten exportieren und das Konto samt Dateien und Embeddings löschen.
- Bitte keine Unterlagen mit echten Patient:innen- oder Klient:innendaten hochladen.

Die Datenschutzseite der App liegt unter `/datenschutz`. Trag dafür `NEXT_PUBLIC_OPERATOR_NAME` und `NEXT_PUBLIC_OPERATOR_CONTACT` ein.

---

Viel Erfolg beim Lernen – du schaffst das 💗
