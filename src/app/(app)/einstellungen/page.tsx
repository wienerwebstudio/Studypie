import Link from "next/link";
import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";
import { AppearanceForm, LearningForm, ProfileForm, ReminderForm, SettingsSection } from "@/components/settings/settings-forms";
import { AccountPanel, UsagePanel } from "@/components/settings/usage-and-account";
import { PageHeader } from "@/components/state";
import { Button } from "@/components/ui/button";
import { getMonthlyUsage } from "@/lib/ai/usage";
import { isAnthropicConfigured, isEmbeddingConfigured, isServiceRoleConfigured } from "@/lib/env.server";
import { Alert } from "@/components/ui/alert";
import { createSupabaseServerClient, requireProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Einstellungen" };

export default async function SettingsPage() {
  const { user, profile } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const usage = await getMonthlyUsage(supabase);
  const monthLabel = new Intl.DateTimeFormat("de-AT", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date());

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Einstellungen" />
      <div className="flex flex-col gap-4">
        <SettingsSection title="Profil">
          <ProfileForm displayName={profile.display_name ?? ""} email={user.email ?? ""} />
          <Button asChild variant="outline" className="self-start">
            <Link href="/passwort-neu">Passwort ändern</Link>
          </Button>
        </SettingsSection>

        <SettingsSection title="Darstellung">
          <AppearanceForm theme={profile.theme} celebrations={profile.celebrations} />
        </SettingsSection>

        <SettingsSection title="Lernen">
          <LearningForm profile={profile} />
        </SettingsSection>

        <SettingsSection title="Erinnerungen" description="Pie schickt dir eine freundliche Nachricht aufs Handy oder den Laptop.">
          <ReminderForm enabled={profile.reminders_enabled} hour={profile.reminder_hour} />
        </SettingsSection>

        <SettingsSection id="verbrauch" title="KI-Verbrauch" description="Jede Anfrage an Claude wird mitgezählt. So behältst du die Kosten im Blick.">
          {!isAnthropicConfigured() ? (
            <Alert variant="warning">Der Claude-API-Key fehlt noch (ANTHROPIC_API_KEY). Bis dahin sind die KI-Funktionen deaktiviert.</Alert>
          ) : null}
          <UsagePanel
            rows={usage.rows}
            totalTokens={usage.totalTokens}
            totalCostUsd={usage.totalCostUsd}
            requests={usage.requests}
            limit={Number(profile.monthly_token_limit)}
            monthLabel={monthLabel}
          />
          <p className="text-xs text-muted-foreground">
            Suche in deinen Unterlagen: {isEmbeddingConfigured() ? "semantisch (Embeddings) + Volltext" : "Volltextsuche (ohne Embedding-Key)"}.
          </p>
        </SettingsSection>

        <SettingsSection id="daten" title="Daten & Konto" description="Deine Daten gehören dir – du kannst sie jederzeit mitnehmen oder löschen.">
          <AccountPanel canDelete={isServiceRoleConfigured()} />
        </SettingsSection>

        <SettingsSection title="Über StudyPie">
          <p className="text-sm text-muted-foreground">
            StudyPie ist deine persönliche Lern-App – ohne Werbung und ohne Tracking.{" "}
            <Link href="/datenschutz" className="font-semibold text-primary underline-offset-4 hover:underline dark:text-pink-300">
              Datenschutz
            </Link>
          </p>
          <form action={signOutAction}>
            <Button type="submit" variant="secondary">
              <LogOut aria-hidden="true" />
              Abmelden
            </Button>
          </form>
        </SettingsSection>
      </div>
    </div>
  );
}
