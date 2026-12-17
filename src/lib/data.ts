import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { StudyDocument, Subject, SubjectStats } from "@/lib/types";
import { isUuid } from "@/lib/utils";

/** Häufige Lesezugriffe – pro Request zwischengespeichert. RLS sorgt dafür, dass nur eigene Daten kommen. */

export const getSubjects = cache(async (): Promise<Subject[]> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("subjects")
    .select("*")
    .eq("archived", false)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Fächer konnten nicht geladen werden: ${error.message}`);
  return (data ?? []) as Subject[];
});

export const getSubject = cache(async (id: string): Promise<Subject> => {
  if (!isUuid(id)) notFound();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("subjects").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`Fach konnte nicht geladen werden: ${error.message}`);
  if (!data) notFound();
  return data as Subject;
});

export const getSubjectStats = cache(async (): Promise<Map<string, SubjectStats>> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_subject_stats");
  if (error) throw new Error(`Kennzahlen konnten nicht geladen werden: ${error.message}`);
  const map = new Map<string, SubjectStats>();
  for (const row of (data ?? []) as SubjectStats[]) map.set(row.subject_id, row);
  return map;
});

export const EMPTY_STATS: Omit<SubjectStats, "subject_id"> = {
  documents_count: 0,
  cards_total: 0,
  cards_new: 0,
  cards_due: 0,
  cards_learning: 0,
  cards_known: 0,
  questions_total: 0,
  questions_answered: 0,
  questions_correct_ratio: null,
};

export function statsFor(map: Map<string, SubjectStats>, subjectId: string): SubjectStats {
  return map.get(subjectId) ?? { subject_id: subjectId, ...EMPTY_STATS };
}

export const getDocuments = cache(async (subjectId: string): Promise<StudyDocument[]> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("documents")
    .select("*")
    .eq("subject_id", subjectId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Unterlagen konnten nicht geladen werden: ${error.message}`);
  return (data ?? []) as StudyDocument[];
});

export const getDocument = cache(async (id: string): Promise<StudyDocument> => {
  if (!isUuid(id)) notFound();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`Unterlage konnte nicht geladen werden: ${error.message}`);
  if (!data) notFound();
  return data as StudyDocument;
});
