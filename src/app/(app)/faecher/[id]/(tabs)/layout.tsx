import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, CalendarDays, Pencil, Trash2 } from "lucide-react";
import { deleteSubjectAction } from "@/app/(app)/faecher/actions";
import { SubjectDeleteButton } from "@/components/subjects/subject-delete-button";
import { examLabel } from "@/components/subjects/subject-card";
import { SubjectFormDialog } from "@/components/subjects/subject-form";
import { SubjectTabs } from "@/components/subjects/subject-tabs";
import { Button } from "@/components/ui/button";
import { getSubject } from "@/lib/data";
import { localDateString } from "@/lib/dates";
import { requireProfile } from "@/lib/supabase/server";

export default async function SubjectLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ profile }, subject] = await Promise.all([requireProfile(), getSubject(id)]);
  const exam = examLabel(subject.exam_date, localDateString(profile.timezone));
  const deleteAction = deleteSubjectAction.bind(null, subject.id);

  return (
    <>
      <Link href="/faecher" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Alle Fächer
      </Link>
      <header className="mb-4 flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-14 shrink-0 place-items-center rounded-2xl text-3xl shadow-soft"
          style={{ background: `${subject.color}33`, boxShadow: `inset 0 -3px 0 ${subject.color}` }}
        >
          {subject.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl leading-tight sm:text-3xl">{subject.name}</h1>
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
            {exam ? <span className={exam.urgent ? "font-semibold text-primary dark:text-pink-300" : undefined}>{exam.text}</span> : "Kein Prüfungstermin"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <SubjectFormDialog
            subject={subject}
            trigger={
              <Button variant="ghost" size="icon" aria-label="Fach bearbeiten">
                <Pencil aria-hidden="true" />
              </Button>
            }
          />
          <SubjectDeleteButton
            name={subject.name}
            action={deleteAction}
            trigger={
              <Button variant="ghost" size="icon" aria-label="Fach löschen">
                <Trash2 aria-hidden="true" />
              </Button>
            }
          />
        </div>
      </header>
      <SubjectTabs subjectId={subject.id} />
      {children}
    </>
  );
}
