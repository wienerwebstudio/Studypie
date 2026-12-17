"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { CalendarPlus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { celebrate } from "@/components/celebration";
import { Button } from "@/components/ui/button";
import { generatePlanAction } from "@/lib/actions/plan";

export function GeneratePlanButton({ subjectId, hasPlan }: { subjectId: string; hasPlan: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={hasPlan ? "secondary" : "default"}
      size={hasPlan ? "default" : "lg"}
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await generatePlanAction(subjectId);
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success(result.message ?? "Plan erstellt");
          if (!hasPlan) celebrate("hearts");
          router.refresh();
        })
      }
    >
      {hasPlan ? <RefreshCw aria-hidden="true" /> : <CalendarPlus aria-hidden="true" />}
      {hasPlan ? "Neu berechnen" : "Lernplan erstellen"}
    </Button>
  );
}
