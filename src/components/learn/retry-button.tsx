"use client";

import { useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { ActionResult } from "@/lib/types";

/** Knopf für Server Actions, die bei Erfolg weiterleiten und bei Fehlern eine Meldung liefern. */
export function ActionButton({
  action,
  children,
  ...props
}: Omit<ButtonProps, "onClick" | "loading"> & { action: () => Promise<ActionResult | void>; children: ReactNode }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      {...props}
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await action();
          if (result && !result.ok) toast.error(result.error);
        })
      }
    >
      {children}
    </Button>
  );
}
