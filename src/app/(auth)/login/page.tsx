import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/auth-forms";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Anmelden" };

const HINTS: Record<string, { variant: "success" | "warning" | "info"; text: string }> = {
  bestaetigt: { variant: "success", text: "Deine E-Mail ist bestätigt. Melde dich jetzt an – Pie freut sich schon! 💗" },
  "link-ungueltig": {
    variant: "warning",
    text: "Der Link ist abgelaufen oder wurde in einem anderen Browser geöffnet. Melde dich an oder fordere einen neuen Link an.",
  },
  geloescht: { variant: "info", text: "Dein Konto und alle Daten wurden gelöscht. Mach's gut! 🍒" },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.weiter === "string" ? params.weiter : undefined;
  const hint = typeof params.hinweis === "string" ? HINTS[params.hinweis] : undefined;
  return (
    <AuthCard title="Schön, dass du da bist!" subtitle="Melde dich an und lern weiter, wo du aufgehört hast.">
      {hint ? (
        <Alert variant={hint.variant} className="mb-4">
          {hint.text}
        </Alert>
      ) : null}
      <LoginForm next={next} />
    </AuthCard>
  );
}
