import type { ReactNode } from "react";
import { Logo } from "@/components/mascot/logo";
import { PieMascot, type PieMood } from "@/components/mascot/pie-mascot";

interface AuthCardProps {
  mood?: PieMood;
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthCard({ mood = "happy", title, subtitle, children }: AuthCardProps) {
  return (
    <div className="w-full max-w-md animate-slide-up">
      <div className="mb-3 flex flex-col items-center text-center">
        <PieMascot mood={mood} size={128} animated />
        <Logo size="lg" showMascot={false} className="mt-1" />
      </div>
      <div className="rounded-3xl border border-border bg-card p-6 shadow-lift sm:p-8">
        <h1 className="text-2xl">{title}</h1>
        <p className="mb-5 mt-1 text-sm text-muted-foreground">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}
