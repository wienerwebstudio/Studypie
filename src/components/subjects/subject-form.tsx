"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type ReactNode } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { createSubjectAction, updateSubjectAction } from "@/app/(app)/faecher/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FieldError, FieldHint, Input, Label, Textarea } from "@/components/ui/input";
import type { Subject } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SUBJECT_COLORS, SUBJECT_EMOJIS } from "@/lib/validation";

interface SubjectFormDialogProps {
  trigger: ReactNode;
  subject?: Subject;
}

export function SubjectFormDialog({ trigger, subject }: SubjectFormDialogProps) {
  const router = useRouter();
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [color, setColor] = useState<string>(subject?.color ?? SUBJECT_COLORS[0]);
  const [emoji, setEmoji] = useState<string>(subject?.emoji ?? SUBJECT_EMOJIS[0]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setColor(subject?.color ?? SUBJECT_COLORS[0]);
      setEmoji(subject?.emoji ?? SUBJECT_EMOJIS[0]);
      setErrors({});
    }
  };

  const submit = (formData: FormData) => {
    formData.set("color", color);
    formData.set("emoji", emoji);
    startTransition(async () => {
      const result = subject ? await updateSubjectAction(subject.id, formData) : await createSubjectAction(formData);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Gespeichert");
      setOpen(false);
      if (!subject && result.data && typeof result.data === "object" && "id" in result.data) {
        router.push(`/faecher/${(result.data as { id: string }).id}/unterlagen`);
      } else {
        router.refresh();
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{subject ? "Fach bearbeiten" : "Neues Fach"}</DialogTitle>
          <DialogDescription>
            {subject ? "Passe Name, Farbe, Emoji oder Prüfungstermin an." : "Gib deinem Fach einen Namen, eine Farbe und ein Emoji."}
          </DialogDescription>
        </DialogHeader>
        <form id={formId} action={submit} className="flex flex-col gap-4">
          <div>
            <Label htmlFor={`${formId}-name`}>Name</Label>
            <Input
              id={`${formId}-name`}
              name="name"
              required
              maxLength={120}
              defaultValue={subject?.name}
              placeholder="z. B. Entwicklungspsychologie"
              aria-invalid={errors.name ? true : undefined}
              autoFocus
            />
            <FieldError>{errors.name}</FieldError>
          </div>

          <fieldset>
            <legend className="mb-1.5 font-heading text-sm font-bold">Emoji</legend>
            <div className="grid grid-cols-8 gap-1.5">
              {SUBJECT_EMOJIS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setEmoji(item)}
                  aria-pressed={emoji === item}
                  aria-label={`Emoji ${item}`}
                  className={cn(
                    "grid aspect-square place-items-center rounded-xl text-xl transition-all",
                    emoji === item ? "scale-105 bg-secondary ring-2 ring-primary" : "bg-muted hover:bg-secondary",
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
            <FieldError>{errors.emoji}</FieldError>
          </fieldset>

          <fieldset>
            <legend className="mb-1.5 font-heading text-sm font-bold">Farbe</legend>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_COLORS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setColor(item)}
                  aria-pressed={color === item}
                  aria-label={`Farbe ${item}`}
                  className={cn(
                    "grid size-9 place-items-center rounded-full text-white transition-transform",
                    color === item && "scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-card",
                  )}
                  style={{ background: item }}
                >
                  {color === item ? <Check className="size-4" aria-hidden="true" /> : null}
                </button>
              ))}
            </div>
            <FieldError>{errors.color}</FieldError>
          </fieldset>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor={`${formId}-exam`}>Prüfungstermin</Label>
              <Input
                id={`${formId}-exam`}
                name="exam_date"
                type="date"
                defaultValue={subject?.exam_date ?? ""}
                aria-invalid={errors.exam_date ? true : undefined}
              />
              <FieldError>{errors.exam_date}</FieldError>
            </div>
            <div>
              <Label htmlFor={`${formId}-minutes`}>Minuten pro Tag</Label>
              <Input
                id={`${formId}-minutes`}
                name="daily_minutes"
                type="number"
                inputMode="numeric"
                min={5}
                max={600}
                step={5}
                defaultValue={subject?.daily_minutes ?? 45}
                aria-invalid={errors.daily_minutes ? true : undefined}
              />
              <FieldError>{errors.daily_minutes}</FieldError>
            </div>
          </div>
          <FieldHint className="-mt-2">Mit einem Prüfungstermin plant Pie deine Lerneinheiten automatisch.</FieldHint>

          <div>
            <Label htmlFor={`${formId}-description`}>Notiz (optional)</Label>
            <Textarea
              id={`${formId}-description`}
              name="description"
              maxLength={2000}
              rows={2}
              defaultValue={subject?.description ?? ""}
              placeholder="z. B. Lehrveranstaltung, Dozent:in, Prüfungsmodus"
            />
          </div>
        </form>
        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
            Abbrechen
          </Button>
          <Button type="submit" form={formId} loading={pending}>
            {subject ? "Speichern" : "Fach anlegen"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
