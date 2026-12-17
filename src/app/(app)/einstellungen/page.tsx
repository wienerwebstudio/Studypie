import Link from "next/link";
import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";
import { AppearanceForm, LearningForm, ProfileForm, ReminderForm, SettingsSection } from "@/components/settings/settings-forms";
import { PageHeader } from "@/components/state";
import { Button } from "@/components/ui/button";
import { requireProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Einstellungen" };

export default async function SettingsPage() {
  const { user, profile } = await requireProfile();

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
