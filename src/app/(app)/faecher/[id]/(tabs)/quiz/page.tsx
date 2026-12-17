import type { Metadata } from "next";
import { QuestionsManager } from "@/components/content/questions-manager";
import { getDocuments, getSubject } from "@/lib/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { QuizQuestion } from "@/lib/types";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Quiz" };

export default async function QuizPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ unterlage?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const subject = await getSubject(id);
  const supabase = await createSupabaseServerClient();
  const [{ data }, documents] = await Promise.all([
    supabase.from("quiz_questions").select("*").eq("subject_id", subject.id).order("created_at", { ascending: false }).limit(3000),
    getDocuments(subject.id),
  ]);
  return (
    <QuestionsManager
      subjectId={subject.id}
      questions={(data ?? []) as QuizQuestion[]}
      documents={documents.map((doc) => ({ id: doc.id, title: doc.title }))}
      initialDocument={query.unterlage && isUuid(query.unterlage) ? query.unterlage : null}
    />
  );
}
