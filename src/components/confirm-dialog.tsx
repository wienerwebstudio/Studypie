"use client";

import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { ActionResult } from "@/lib/types";

interface ConfirmDialogProps {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  confirmVariant?: ButtonProps["variant"];
  /** Server Action o. Ä. – das Ergebnis wird als Toast angezeigt. */
  action: () => Promise<ActionResult<unknown> | void>;
  onDone?: () => void;
}

export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel = "Löschen",
  confirmVariant = "destructive",
  action,
  onDone,
}: ConfirmDialogProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const confirm = () => {
    startTransition(async () => {
      try {
        const result = await action();
        if (result && !result.ok) {
          toast.error(result.error);
          return;
        }
        if (result && result.ok && result.message) toast.success(result.message);
        setOpen(false);
        onDone?.();
      } catch {
        toast.error("Das hat leider nicht geklappt. Versuch es bitte noch einmal.");
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild>
            <div>{description}</div>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
            Abbrechen
          </Button>
          <Button variant={confirmVariant} onClick={confirm} loading={pending}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
