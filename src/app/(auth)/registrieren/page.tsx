import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Registrieren" };

export default function RegisterPage() {
  return (
    <AuthCard mood="proud" title="Willkommen bei StudyPie!" subtitle="Erstell dein Konto – in einer Minute kannst du loslegen.">
      <RegisterForm />
    </AuthCard>
  );
}
