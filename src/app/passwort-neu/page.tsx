import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { NewPasswordForm } from "@/components/auth/auth-forms";
import { getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Neues Passwort" };
export const dynamic = "force-dynamic";

export default async function NewPasswordPage() {
  const user = await getUser();
  if (!user) redirect("/login?hinweis=link-ungueltig");
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <AuthCard mood="happy" title="Neues Passwort" subtitle="Such dir ein neues Passwort aus – danach geht's direkt weiter.">
        <NewPasswordForm />
      </AuthCard>
    </div>
  );
}
