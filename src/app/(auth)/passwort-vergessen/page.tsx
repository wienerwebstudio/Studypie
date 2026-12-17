import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Passwort vergessen" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      mood="thinking"
      title="Passwort vergessen?"
      subtitle="Kein Stress – das passiert den Besten. Wir schicken dir einen Link zum Zurücksetzen."
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
