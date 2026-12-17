"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ErrorState } from "@/components/state";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <ErrorState
      action={
        <>
          <Button onClick={reset}>Nochmal versuchen</Button>
          <Button asChild variant="secondary">
            <Link href="/">Zur Startseite</Link>
          </Button>
        </>
      }
    >
      Pie hat sich kurz verschluckt. Deine Daten sind sicher – probier es einfach noch einmal.
      {error.digest ? <span className="mt-2 block text-xs opacity-70">Fehler-ID: {error.digest}</span> : null}
    </ErrorState>
  );
}
