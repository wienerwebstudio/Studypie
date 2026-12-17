import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/mascot/logo";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Datenschutz" };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-soft sm:p-6">
      <h2 className="mb-2 text-lg">{title}</h2>
      <div className="prose-pie text-[0.95rem]">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <header className="mb-6">
        <Link href="/">
          <Logo />
        </Link>
        <h1 className="mt-5 text-3xl">Datenschutz</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Kurz und ehrlich: Was StudyPie speichert, wo es liegt und wie du alles wieder löschen kannst. Stand: {LEGAL.lastUpdated}
        </p>
      </header>

      <div className="flex flex-col gap-4">
        <Section title="Das Wichtigste in Kürze">
          <ul>
            <li>StudyPie ist eine private Lern-App – ohne Werbung, ohne Tracking, ohne Analyse-Tools.</li>
            <li>Deine Unterlagen, Karteikarten und Chats gehören dir. Nur du kannst sie sehen (technisch abgesichert über Row Level Security).</li>
            <li>Datenbank und Dateien liegen bei Supabase in der Region {LEGAL.supabaseRegion}.</li>
            <li>Für KI-Funktionen werden Textauszüge an Anthropic (Claude) geschickt – mehr dazu unten.</li>
            <li>Du kannst dein Konto samt allen Daten jederzeit selbst löschen: Einstellungen → „Konto löschen“.</li>
          </ul>
        </Section>

        <Section title="Verantwortlich">
          <p>
            Verantwortlich im Sinne der DSGVO ist: <strong>{LEGAL.operatorName}</strong>
            <br />
            Kontakt für Datenschutzanfragen: <strong>{LEGAL.operatorContact}</strong>
          </p>
        </Section>

        <Section title="Welche Daten verarbeitet werden">
          <ul>
            <li>
              <strong>Konto:</strong> E-Mail-Adresse, Passwort (nur als sicherer Hash bei Supabase), Anzeigename.
            </li>
            <li>
              <strong>Lerninhalte:</strong> hochgeladene Dateien (PDF, Word, PowerPoint, Bilder), der daraus gewonnene Text,
              Zusammenfassungen, Karteikarten, Quizfragen und Chatverläufe.
            </li>
            <li>
              <strong>Lernfortschritt:</strong> Wiederholungen und Bewertungen deiner Karten, Quiz-Ergebnisse, Lernplan, Streak, XP,
              Pomodoro-Sitzungen.
            </li>
            <li>
              <strong>Technisches:</strong> Token-Verbrauch der KI-Anfragen (zur Kostenkontrolle), Einstellungen sowie – nur wenn du
              Erinnerungen aktivierst – die Push-Adresse deines Browsers.
            </li>
          </ul>
        </Section>

        <Section title="Wozu und auf welcher Rechtsgrundlage">
          <p>
            Die Daten werden ausschließlich verarbeitet, um dir die Lernfunktionen bereitzustellen (Art. 6 Abs. 1 lit. b DSGVO).
            Push-Erinnerungen gibt es nur mit deiner Einwilligung (Art. 6 Abs. 1 lit. a DSGVO) – du kannst sie jederzeit in den
            Einstellungen wieder abschalten.
          </p>
        </Section>

        <Section title="Wo die Daten liegen und wer mithilft">
          <ul>
            <li>
              <strong>Supabase</strong> (Datenbank, Login, Dateispeicher): Region {LEGAL.supabaseRegion}.
            </li>
            <li>
              <strong>Netlify</strong> (Hosting der App): liefert die Seiten aus und führt die Serverfunktionen aus. Dabei fallen
              kurzzeitig technische Zugriffsdaten (z. B. IP-Adresse) an.
            </li>
            <li>
              <strong>Anthropic</strong> (KI-Modell Claude): Für Erklärungen, Zusammenfassungen, Karteikarten, Quizfragen und
              Texterkennung werden die jeweils benötigten Textauszüge bzw. Seitenbilder sowie deine Frage an die Claude-API
              gesendet. Die Verarbeitung kann außerhalb der EU (USA) stattfinden. Laut Anthropic werden API-Daten standardmäßig
              nicht zum Training der Modelle verwendet.
            </li>
            <li>
              <strong>Voyage AI</strong> (nur falls aktiviert): berechnet aus Textabschnitten Zahlenvektoren für die semantische
              Suche. Ohne diese Option nutzt StudyPie die Volltextsuche der eigenen Datenbank.
            </li>
          </ul>
          <p>
            Mit diesen Dienstleistern bestehen Verträge zur Auftragsverarbeitung bzw. Standardvertragsklauseln der jeweiligen
            Anbieter. Lade bitte keine Unterlagen hoch, die echte Patient:innen- oder Klient:innendaten enthalten.
          </p>
        </Section>

        <Section title="Cookies und lokaler Speicher">
          <p>
            StudyPie setzt nur technisch notwendige Cookies für deine Anmeldung. Im Browser werden außerdem dein Farbschema und –
            wenn du die App installierst – Icons und die Offline-Seite gespeichert. Es gibt keine Tracking- oder Marketing-Cookies.
          </p>
        </Section>

        <Section title="Speicherdauer und Löschung">
          <p>
            Deine Daten bleiben gespeichert, solange dein Konto besteht. Einzelne Unterlagen, Karten oder Chats kannst du jederzeit
            löschen. Mit „Konto löschen“ in den Einstellungen werden dein Konto, alle Inhalte, alle Dateien im Speicher und alle
            Such-Vektoren (Embeddings) unwiderruflich entfernt.
          </p>
        </Section>

        <Section title="Deine Rechte">
          <p>
            Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und
            Widerspruch sowie darauf, eine Einwilligung jederzeit zu widerrufen. Schreib dafür einfach an die oben genannte
            Kontaktadresse. Außerdem kannst du dich bei der österreichischen Datenschutzbehörde beschweren (
            <a href="https://www.dsb.gv.at" rel="noopener noreferrer" target="_blank">
              www.dsb.gv.at
            </a>
            ).
          </p>
        </Section>
      </div>

      <p className="mt-6 text-center text-sm">
        <Link href="/" className="font-semibold text-primary underline-offset-4 hover:underline dark:text-pink-300">
          Zurück zu StudyPie
        </Link>
      </p>
    </div>
  );
}
