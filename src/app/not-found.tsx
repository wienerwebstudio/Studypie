import Link from "next/link";
import { EmptyState } from "@/components/state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-10">
      <EmptyState
        mood="thinking"
        title="Hm, diese Seite gibt es nicht"
        action={
          <Button asChild>
            <Link href="/">Zurück zur Startseite</Link>
          </Button>
        }
      >
        Vielleicht hat sich ein Tippfehler eingeschlichen – oder das Stück Kuchen wurde schon gegessen. 🍒
      </EmptyState>
    </div>
  );
}
