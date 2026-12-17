"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { STORAGE_BUCKET } from "@/lib/documents";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionResult, Subject } from "@/lib/types";
import { isUuid } from "@/lib/utils";
import { fieldErrorsOf, subjectSchema } from "@/lib/validation";

async function authed() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return { supabase, user: data.user };
}

function readSubjectForm(formData: FormData) {
  return subjectSchema.safeParse({
    name: formData.get("name") ?? "",
    description: formData.get("description") ?? "",
    color: formData.get("color") ?? "#F472B6",
    emoji: formData.get("emoji") ?? "📚",
    exam_date: formData.get("exam_date") ?? "",
    daily_minutes: formData.get("daily_minutes") || 45,
  });
}

export async function createSubjectAction(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const { supabase } = await authed();
  await enforceRateLimit(supabase, "write");
  const parsed = readSubjectForm(formData);
  if (!parsed.success) {
    return { ok: false, error: "Bitte prüf deine Eingaben.", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const { data, error } = await supabase.from("subjects").insert(parsed.data).select("id").single();
  if (error || !data) return { ok: false, error: "Das Fach konnte nicht angelegt werden. Versuch es bitte noch einmal." };
  revalidatePath("/faecher");
  revalidatePath("/");
  return { ok: true, data: { id: (data as Pick<Subject, "id">).id }, message: "Fach angelegt 💗" };
}

export async function updateSubjectAction(id: string, formData: FormData): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: "Ungültige ID." };
  const { supabase } = await authed();
  await enforceRateLimit(supabase, "write");
  const parsed = readSubjectForm(formData);
  if (!parsed.success) {
    return { ok: false, error: "Bitte prüf deine Eingaben.", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const { data, error } = await supabase.from("subjects").update(parsed.data).eq("id", id).select("id");
  if (error || !data || data.length === 0) return { ok: false, error: "Das Fach konnte nicht gespeichert werden." };
  revalidatePath("/faecher");
  revalidatePath(`/faecher/${id}`, "layout");
  revalidatePath("/");
  return { ok: true, data: undefined, message: "Gespeichert" };
}

export async function deleteSubjectAction(id: string): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: "Ungültige ID." };
  const { supabase } = await authed();
  await enforceRateLimit(supabase, "write");

  // Erst die Dateien im Storage entfernen, dann das Fach (alles Weitere löscht die Datenbank kaskadierend).
  const { data: docs } = await supabase.from("documents").select("storage_path").eq("subject_id", id);
  const paths = ((docs ?? []) as Array<{ storage_path: string | null }>)
    .map((doc) => doc.storage_path)
    .filter((path): path is string => Boolean(path));
  if (paths.length > 0) {
    const { error: storageError } = await supabase.storage.from(STORAGE_BUCKET).remove(paths);
    if (storageError) console.error("[studypie] Dateien konnten nicht gelöscht werden:", storageError.message);
  }

  const { error } = await supabase.from("subjects").delete().eq("id", id);
  if (error) return { ok: false, error: "Das Fach konnte nicht gelöscht werden." };
  revalidatePath("/faecher");
  revalidatePath("/");
  return { ok: true, data: undefined, message: "Fach gelöscht" };
}

export async function deleteDocumentAction(id: string): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: "Ungültige ID." };
  const { supabase } = await authed();
  await enforceRateLimit(supabase, "write");
  const { data: doc } = await supabase.from("documents").select("id, subject_id, storage_path").eq("id", id).maybeSingle();
  if (!doc) return { ok: false, error: "Diese Unterlage gibt es nicht (mehr)." };
  const row = doc as { id: string; subject_id: string; storage_path: string | null };
  if (row.storage_path) {
    const { error: storageError } = await supabase.storage.from(STORAGE_BUCKET).remove([row.storage_path]);
    if (storageError) console.error("[studypie] Datei konnte nicht gelöscht werden:", storageError.message);
  }
  const { error } = await supabase.from("documents").delete().eq("id", id);
  if (error) return { ok: false, error: "Die Unterlage konnte nicht gelöscht werden." };
  revalidatePath(`/faecher/${row.subject_id}`, "layout");
  return { ok: true, data: undefined, message: "Unterlage gelöscht" };
}

export async function renameDocumentAction(id: string, title: string): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: "Ungültige ID." };
  const clean = title.trim().slice(0, 200);
  if (!clean) return { ok: false, error: "Der Titel darf nicht leer sein." };
  const { supabase } = await authed();
  await enforceRateLimit(supabase, "write");
  const { data, error } = await supabase.from("documents").update({ title: clean }).eq("id", id).select("subject_id");
  if (error || !data || data.length === 0) return { ok: false, error: "Der Titel konnte nicht gespeichert werden." };
  revalidatePath(`/faecher/${(data[0] as { subject_id: string }).subject_id}`, "layout");
  return { ok: true, data: undefined, message: "Gespeichert" };
}
