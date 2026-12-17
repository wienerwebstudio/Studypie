import Link from "next/link";
import type { Metadata } from "next";
import { ChevronRight, MessageCircleHeart } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/state";
import { Button } from "@/components/ui/button";
import { getSubjects } from "@/lib/data";
import { formatDateTime } from "@/lib/dates";
import { createSupabaseServerClient, requireProfile } from "@/lib/supabase/server";
import type { ChatThread } from "@/lib/types";

export const metadata: Metadata = { title: "Pie fragen" };

export default async function ChatHubPage() {
  const { profile } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const [subjects, threadsResult] = await Promise.all([
    getSubjects(),
    supabase.from("chat_threads").select("*").order("updated_at", { ascending: false }).limit(8),
  ]);
  const threads = (threadsResult.data ?? []) as ChatThread[];
  const subjectById = new Map(subjects.map((subject) => [subject.id, subject]));

  if (subjects.length === 0) {
    return (
      <>
        <PageHeader title="Pie fragen" />
        <EmptyState
          title="Pie wartet schon auf dich"
          action={
            <Button asChild>
              <Link href="/faecher">Erstes Fach anlegen</Link>
            </Button>
          }
        >
          Leg zuerst ein Fach an und lade Unterlagen hoch. Danach erklärt dir Pie alles, fragt dich ab und sagt dir immer, auf
          welcher Seite es steht.
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Pie fragen" description="Wähl ein Fach – Pie antwortet anhand deiner Unterlagen, mit Quellenangabe." />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {subjects.map((subject) => (
          <Link
            key={subject.id}
            href={`/faecher/${subject.id}/chat`}
            className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift"
          >
            <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl" style={{ background: `${subject.color}26` }}>
              {subject.emoji}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-heading text-lg font-bold leading-tight">{subject.name}</span>
              <span className="text-sm text-muted-foreground">Neuen Chat starten</span>
            </span>
            <MessageCircleHeart className="size-5 text-primary dark:text-pie-pink" aria-hidden="true" />
          </Link>
        ))}
      </div>

      {threads.length > 0 ? (
        <section className="mt-7" aria-labelledby="recent-chats">
          <h2 id="recent-chats" className="mb-2 text-lg">
            Zuletzt
          </h2>
          <ul className="flex flex-col gap-1.5">
            {threads.map((thread) => {
              const subject = subjectById.get(thread.subject_id);
              if (!subject) return null;
              return (
                <li key={thread.id}>
                  <Link
                    href={`/faecher/${thread.subject_id}/chat?t=${thread.id}`}
                    className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-soft hover:border-input"
                  >
                    <span aria-hidden="true" className="text-xl">
                      {subject.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-heading font-bold">{thread.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {subject.name} · {formatDateTime(thread.updated_at, profile.timezone)}
                      </span>
                    </span>
                    <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </>
  );
}
