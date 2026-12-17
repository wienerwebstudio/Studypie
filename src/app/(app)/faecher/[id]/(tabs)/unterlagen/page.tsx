import type { Metadata } from "next";
import { DocumentsManager } from "@/components/documents/documents-manager";
import { getDocuments, getSubject } from "@/lib/data";

export const metadata: Metadata = { title: "Unterlagen" };

export default async function DocumentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const subject = await getSubject(id);
  const documents = await getDocuments(subject.id);
  return <DocumentsManager subjectId={subject.id} documents={documents} />;
}
