import type { Metadata } from "next";
import { ChatView } from "@/components/chat/chat-view";
import { getSubject } from "@/lib/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ChatMessage, ChatThread } from "@/lib/types";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Pie fragen" };

export default async function SubjectChatPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const subject = await getSubject(id);
  const supabase = await createSupabaseServerClient();

  const [threadsResult, docsResult] = await Promise.all([
    supabase.from("chat_threads").select("*").eq("subject_id", subject.id).order("updated_at", { ascending: false }).limit(50),
    supabase.from("documents").select("id", { count: "exact", head: true }).eq("subject_id", subject.id).eq("status", "ready"),
  ]);
  const threads = (threadsResult.data ?? []) as ChatThread[];

  const requested = query.t && isUuid(query.t) ? query.t : null;
  const activeThread = requested ? (threads.find((thread) => thread.id === requested) ?? null) : null;
  let messages: ChatMessage[] = [];
  if (activeThread) {
    const { data } = await supabase
      .from("chat_messages")
      .select("id, thread_id, role, content, mode, sources, cards, created_at")
      .eq("thread_id", activeThread.id)
      .order("created_at", { ascending: true })
      .limit(300);
    messages = (data ?? []) as ChatMessage[];
  }

  return (
    <ChatView
      key={activeThread?.id ?? "neu"}
      subject={{ id: subject.id, name: subject.name, emoji: subject.emoji, color: subject.color }}
      threads={threads}
      initialThreadId={activeThread?.id ?? null}
      initialMessages={messages}
      hasDocuments={(docsResult.count ?? 0) > 0}
    />
  );
}
