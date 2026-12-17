"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import type { ActionResult } from "@/lib/types";

export function SubjectDeleteButton({
  name,
  action,
  trigger,
}: {
  name: string;
  action: () => Promise<ActionResult>;
  trigger: ReactNode;
}) {
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={trigger}
      title={`„${name}“ löschen?`}
      description="Damit werden auch alle Unterlagen, Karteikarten, Quizfragen, Chats und der Lernplan dieses Fachs unwiderruflich gelöscht."
      confirmLabel="Fach löschen"
      action={action}
      onDone={() => router.push("/faecher")}
    />
  );
}
