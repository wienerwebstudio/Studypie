import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PieMascot } from "@/components/mascot/pie-mascot";
import { Logo } from "@/components/mascot/logo";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Einrichtung" };
export const dynamic = "force-dynamic";

const STEPS = [
  {
    title: "Supabase-Projekt anlegen",
    text: "Erstelle auf supabase.com ein Projekt in einer EU-Region (z. B. Frankfurt) und spiele die Migrationen aus supabase/migrations ein.",
  },
  {
    title: "Keys eintragen",
    text: "Kopiere .env.example nach .env.local und trage NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY und ANTHROPIC_API_KEY ein.",
  },
  {
    title: "Neu starten",
    text: "Starte den Server neu (npm run dev) – oder trage die Variablen bei Netlify ein und deploye erneut.",
  },
];

export default function SetupPage() {
  if (isSupabaseConfigured()) redirect("/");
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-10">
      <div className="flex flex-col items-center text-center">
        <PieMascot mood="thinking" size={132} animated />
        <Logo size="lg" showMascot={false} />
        <h1 className="mt-4 text-2xl">Fast fertig – StudyPie braucht noch seine Zutaten</h1>
        <p className="mt-2 text-muted-foreground">
          Die Verbindung zu Supabase ist noch nicht eingerichtet. Drei kurze Schritte, dann kann es losgehen:
        </p>
      </div>
      <ol className="mt-6 flex flex-col gap-3">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-heading font-bold text-primary-foreground">
              {index + 1}
            </span>
            <div>
              <h2 className="text-base">{step.title}</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        Die ausführliche Anleitung steht in der <code className="rounded bg-muted px-1.5 py-0.5">README.md</code>.
      </p>
    </div>
  );
}
