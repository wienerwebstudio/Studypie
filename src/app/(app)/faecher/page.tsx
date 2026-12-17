import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/state";
import { SubjectCard } from "@/components/subjects/subject-card";
import { SubjectFormDialog } from "@/components/subjects/subject-form";
import { Button } from "@/components/ui/button";
import { getSubjects, getSubjectStats, statsFor } from "@/lib/data";
import { localDateString } from "@/lib/dates";
import { requireProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Fächer" };

export default async function SubjectsPage() {
  const { profile } = await requireProfile();
  const [subjects, stats] = await Promise.all([getSubjects(), getSubjectStats()]);
  const today = localDateString(profile.timezone);

  const createButton = (
    <SubjectFormDialog
      trigger={
        <Button>
          <Plus aria-hidden="true" />
          Neues Fach
        </Button>
      }
    />
  );

  return (
    <>
      <PageHeader
        title="Deine Fächer"
        description="Pro Fach sammelst du Unterlagen, Karteikarten, Quizfragen und Chats."
        actions={subjects.length > 0 ? createButton : null}
      />
      {subjects.length === 0 ? (
        <EmptyState title="Noch kein Fach angelegt" action={createButton}>
          Leg dein erstes Fach an – zum Beispiel „Entwicklungspsychologie“. Danach kannst du Skripten hochladen und Pie macht
          Karteikarten daraus. 🍒
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {subjects.map((subject) => (
            <SubjectCard key={subject.id} subject={subject} stats={statsFor(stats, subject.id)} today={today} />
          ))}
        </div>
      )}
    </>
  );
}
