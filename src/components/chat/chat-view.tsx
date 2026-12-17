"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ArrowLeft, ArrowUp, Check, History, MessageSquarePlus, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { celebrate } from "@/components/celebration";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Markdown } from "@/components/markdown";
import { PieMascot } from "@/components/mascot/pie-mascot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deleteThreadAction, saveChatCardsAction } from "@/lib/actions/chat";
import { CHAT_MODE_META, CHAT_MODES, type ChatMode } from "@/lib/ai/prompts";
import { formatSource } from "@/lib/extract/chunk";
import { ApiError } from "@/lib/extract/browser";
import { postStream } from "@/lib/stream-client";
import { CARD_TYPE_LABELS, type ChatMessage, type ChatSource, type ChatThread, type DraftCard } from "@/lib/types";
import { cn } from "@/lib/utils";

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: ChatSource[];
  cards: DraftCard[] | null;
  /** echte Datenbank-ID (für „Karten übernehmen“) – fehlt, solange gestreamt wird */
  persistedId: string | null;
  pending?: boolean;
  failed?: boolean;
}

interface ChatViewProps {
  subject: { id: string; name: string; emoji: string; color: string };
  threads: ChatThread[];
  initialThreadId: string | null;
  initialMessages: ChatMessage[];
  hasDocuments: boolean;
}

const SUGGESTIONS = [
  "Was sind die wichtigsten Begriffe in meinen Unterlagen?",
  "Erklär mir das schwierigste Konzept ganz einfach.",
  "Welche Theorien und Vertreter:innen sollte ich kennen?",
];

function toUi(message: ChatMessage): UiMessage {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    sources: message.sources ?? [],
    cards: message.cards ?? null,
    persistedId: message.id,
  };
}

function SourceList({ sources }: { sources: ChatSource[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (sources.length === 0) return null;
  const active = sources.find((source) => source.n === open);
  return (
    <div className="mt-2">
      <p className="mb-1 text-xs font-semibold text-muted-foreground">Quellen aus deinen Unterlagen</p>
      <div className="flex flex-wrap gap-1.5">
        {sources.map((source) => {
          const where = formatSource(null, source.page_from, source.page_to);
          return (
            <button
              key={source.n}
              type="button"
              onClick={() => setOpen(open === source.n ? null : source.n)}
              aria-expanded={open === source.n}
              className={cn(
                "max-w-full truncate rounded-full border px-2.5 py-1 text-left text-xs font-medium transition-colors",
                open === source.n ? "border-primary bg-secondary text-secondary-foreground" : "border-border bg-card text-muted-foreground hover:border-input",
              )}
            >
              <span className="font-bold text-primary dark:text-pie-pink">[{source.n}]</span> {source.title}
              {where ? `, ${where}` : ""}
            </button>
          );
        })}
      </div>
      {active ? (
        <blockquote className="mt-2 rounded-xl border-l-4 border-accent bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          „{active.excerpt}“
        </blockquote>
      ) : null}
    </div>
  );
}

function CardDrafts({
  subjectId,
  messageId,
  cards,
  onSaved,
}: {
  subjectId: string;
  messageId: string | null;
  cards: DraftCard[];
  onSaved: (cards: DraftCard[]) => void;
}) {
  const [selected, setSelected] = useState<Set<number>>(() => new Set(cards.map((_, index) => index).filter((index) => !cards[index]!.saved)));
  const [pending, startTransition] = useTransition();
  const open = cards.filter((card) => !card.saved).length;

  const save = () => {
    if (!messageId) return;
    const indexes = [...selected].filter((index) => !cards[index]?.saved);
    if (indexes.length === 0) return;
    startTransition(async () => {
      const result = await saveChatCardsAction(subjectId, messageId, indexes);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Gespeichert");
      if (result.data.saved > 0) celebrate("hearts");
      onSaved(result.data.cards);
      setSelected(new Set());
    });
  };

  return (
    <div className="mt-3 flex flex-col gap-2">
      {cards.map((card, index) => {
        const checked = selected.has(index);
        return (
          <label
            key={index}
            className={cn(
              "flex cursor-pointer gap-3 rounded-2xl border-2 p-3 transition-colors",
              card.saved ? "cursor-default border-transparent bg-success-soft" : checked ? "border-primary bg-card" : "border-border bg-card",
            )}
          >
            <span className="pt-0.5">
              {card.saved ? (
                <span className="grid size-5 place-items-center rounded-full bg-success text-white dark:text-[#14432a]">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
              ) : (
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setSelected((current) => {
                      const next = new Set(current);
                      if (next.has(index)) next.delete(index);
                      else next.add(index);
                      return next;
                    })
                  }
                  className="size-5 accent-[var(--primary)]"
                  aria-label={`Karte ${index + 1} auswählen`}
                />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="mb-1 flex flex-wrap items-center gap-1.5">
                <Badge>{CARD_TYPE_LABELS[card.card_type] ?? "Karte"}</Badge>
                {card.saved ? <Badge variant="success">im Lernset</Badge> : null}
              </span>
              <span className="block whitespace-pre-wrap font-heading text-sm font-bold leading-snug">{card.front}</span>
              <span className="mt-1 block whitespace-pre-wrap text-sm text-muted-foreground">{card.back}</span>
              {card.source_label ? <span className="mt-1 block text-xs text-muted-foreground/80">{card.source_label}</span> : null}
            </span>
          </label>
        );
      })}
      {open > 0 ? (
        <Button onClick={save} loading={pending} disabled={!messageId || selected.size === 0} className="self-start">
          {selected.size === 0 ? "Karten auswählen" : selected.size === 1 ? "1 Karte ins Lernset übernehmen" : `${selected.size} Karten ins Lernset übernehmen`}
        </Button>
      ) : (
        <p className="text-sm font-semibold text-success">Alle Karten sind in deinem Lernset. 💗</p>
      )}
    </div>
  );
}

export function ChatView({ subject, threads, initialThreadId, initialMessages, hasDocuments }: ChatViewProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<UiMessage[]>(() => initialMessages.map(toUi));
  const [threadId, setThreadId] = useState<string | null>(initialThreadId);
  const [mode, setMode] = useState<ChatMode>("free");
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);
  const counter = useRef(0);

  const meta = CHAT_MODE_META[mode];
  const hasAssistant = messages.some((message) => message.role === "assistant" && !message.failed);
  const starter = mode === "flashcards" ? (hasAssistant ? meta.starter : undefined) : meta.starter;
  const canSend = !streaming && (input.trim().length > 0 || Boolean(starter));

  // Automatisch nach unten scrollen – außer die Nutzerin liest gerade weiter oben.
  useEffect(() => {
    const element = scroller.current;
    if (element && stickToBottom.current) element.scrollTop = element.scrollHeight;
  }, [messages]);

  const onScroll = () => {
    const element = scroller.current;
    if (!element) return;
    stickToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
  };

  const resize = () => {
    const element = textarea.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  };

  const send = useCallback(
    async (text: string, sendMode: ChatMode) => {
      const content = text.trim();
      if (!content || streaming) return;
      counter.current += 1;
      const userId = `local-user-${counter.current}`;
      const assistantId = `local-assistant-${counter.current}`;
      stickToBottom.current = true;
      setMessages((list) => [
        ...list.filter((message) => !message.failed),
        { id: userId, role: "user", content, sources: [], cards: null, persistedId: null },
        { id: assistantId, role: "assistant", content: "", sources: [], cards: null, persistedId: null, pending: true },
      ]);
      setInput("");
      requestAnimationFrame(resize);
      setStreaming(true);
      const abort = new AbortController();
      controller.current = abort;

      const patch = (update: (message: UiMessage) => UiMessage) =>
        setMessages((list) => list.map((message) => (message.id === assistantId ? update(message) : message)));

      try {
        await postStream(
          "/api/chat",
          { subjectId: subject.id, threadId, message: content, mode: sendMode },
          (event) => {
            switch (event.t) {
              case "meta":
                if (typeof event.threadId === "string") {
                  setThreadId(event.threadId);
                  if (event.newThread) window.history.replaceState(null, "", `/faecher/${subject.id}/chat?t=${event.threadId}`);
                }
                break;
              case "delta":
                patch((message) => ({ ...message, content: message.content + String(event.v ?? "") }));
                break;
              case "reset":
                patch((message) => ({ ...message, content: "" }));
                break;
              case "cards":
                patch((message) => ({ ...message, cards: (event.cards as DraftCard[]) ?? null }));
                break;
              case "done":
                patch((message) => ({
                  ...message,
                  pending: false,
                  persistedId: typeof event.messageId === "string" ? event.messageId : null,
                  sources: (event.sources as ChatSource[]) ?? [],
                }));
                break;
              default:
                break;
            }
          },
          abort.signal,
        );
        patch((message) => ({ ...message, pending: false }));
      } catch (error) {
        const aborted = error instanceof DOMException && error.name === "AbortError";
        if (aborted) {
          patch((message) => ({ ...message, pending: false, content: message.content || "*(abgebrochen)*" }));
        } else {
          const text = error instanceof ApiError ? error.message : "Da ist etwas schiefgegangen. Bitte versuch es noch einmal.";
          patch((message) => ({ ...message, pending: false, failed: true, content: text }));
          setInput(content);
          requestAnimationFrame(resize);
        }
      } finally {
        setStreaming(false);
        controller.current = null;
      }
    },
    [streaming, subject.id, threadId],
  );

  const submit = () => {
    if (!canSend) return;
    void send(input.trim() || starter || "", mode);
  };

  const newChat = () => {
    controller.current?.abort();
    setMessages([]);
    setThreadId(null);
    setInput("");
    setHistoryOpen(false);
    window.history.replaceState(null, "", `/faecher/${subject.id}/chat`);
    textarea.current?.focus();
  };

  return (
    <div className="flex h-[calc(100dvh-2.75rem)] flex-col lg:h-[calc(100dvh-4.5rem)]">
      {/* ── Kopf ── */}
      <header className="flex items-center gap-2 pb-3">
        <Button asChild variant="ghost" size="icon" aria-label="Zurück zum Fach">
          <Link href={`/faecher/${subject.id}`}>
            <ArrowLeft aria-hidden="true" />
          </Link>
        </Button>
        <PieMascot mood={streaming ? "thinking" : "happy"} size={42} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg leading-tight">Pie</h1>
          <p className="truncate text-xs text-muted-foreground">
            {subject.emoji} {subject.name}
          </p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Neuer Chat" title="Neuer Chat" onClick={newChat}>
          <MessageSquarePlus aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Frühere Chats" title="Frühere Chats" onClick={() => setHistoryOpen(true)}>
          <History aria-hidden="true" />
        </Button>
      </header>

      {/* ── Verlauf ── */}
      <div ref={scroller} onScroll={onScroll} className="-mx-4 flex-1 overflow-y-auto px-4 lg:-mx-2 lg:px-2" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex min-h-full flex-col items-center justify-center py-6 text-center">
            <PieMascot mood="happy" size={120} animated />
            <h2 className="mt-2 text-xl">Hi, ich bin Pie! 💗</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              {hasDocuments
                ? `Frag mich alles zu „${subject.name}“. Ich antworte anhand deiner Unterlagen und sage dir immer, wo es steht.`
                : `In „${subject.name}“ gibt es noch keine Unterlagen. Ich kann dir mit allgemeinem Fachwissen helfen – mit deinen Skripten werde ich aber viel genauer.`}
            </p>
            <div className="mt-4 flex w-full max-w-md flex-col gap-2">
              {hasDocuments ? (
                SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void send(suggestion, "free")}
                    className="rounded-2xl border border-border bg-card px-4 py-2.5 text-left text-sm font-medium shadow-soft transition-colors hover:border-input"
                  >
                    {suggestion}
                  </button>
                ))
              ) : (
                <Button asChild variant="secondary">
                  <Link href={`/faecher/${subject.id}/unterlagen`}>Unterlagen hochladen</Link>
                </Button>
              )}
            </div>
          </div>
        ) : (
          <ol className="flex flex-col gap-4 pb-4">
            {messages.map((message) =>
              message.role === "user" ? (
                <li key={message.id} className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-br-lg bg-primary px-4 py-2.5 text-[0.95rem] leading-relaxed text-primary-foreground shadow-soft">
                    {message.content}
                  </div>
                </li>
              ) : (
                <li key={message.id} className="flex items-start gap-2">
                  <PieMascot mood={message.failed ? "sad" : message.pending ? "thinking" : "happy"} size={34} className="mt-1 hidden sm:block" />
                  <div className="min-w-0 max-w-full flex-1 sm:max-w-[88%]">
                    <div
                      className={cn(
                        "rounded-3xl rounded-bl-lg border px-4 py-3 shadow-soft",
                        message.failed ? "border-transparent bg-danger-soft text-destructive" : "border-border bg-card",
                      )}
                    >
                      {message.content ? (
                        <Markdown className="text-[0.95rem]">{message.content}</Markdown>
                      ) : (
                        <span className="flex items-center gap-1.5 py-1" role="status" aria-label="Pie schreibt">
                          {[0, 1, 2].map((dot) => (
                            <span key={dot} className="size-2 animate-bounce rounded-full bg-accent" style={{ animationDelay: `${dot * 120}ms` }} />
                          ))}
                        </span>
                      )}
                      {message.cards && message.cards.length > 0 ? (
                        <CardDrafts
                          subjectId={subject.id}
                          messageId={message.persistedId}
                          cards={message.cards}
                          onSaved={(cards) => setMessages((list) => list.map((item) => (item.id === message.id ? { ...item, cards } : item)))}
                        />
                      ) : null}
                    </div>
                    {!message.pending ? <SourceList sources={message.sources} /> : null}
                  </div>
                </li>
              ),
            )}
          </ol>
        )}
      </div>

      {/* ── Eingabe ── */}
      <div className="pb-safe pt-2">
        <div className="scrollbar-none -mx-4 mb-2 flex gap-1.5 overflow-x-auto px-4 lg:mx-0 lg:px-0" role="group" aria-label="Modus wählen">
          {CHAT_MODES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setMode(item);
                textarea.current?.focus();
              }}
              aria-pressed={mode === item}
              className={cn(
                "whitespace-nowrap rounded-full border-2 px-3 py-1.5 text-sm font-semibold transition-colors",
                mode === item ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:border-input",
              )}
            >
              <span aria-hidden="true">{CHAT_MODE_META[item].emoji}</span> {CHAT_MODE_META[item].label}
            </button>
          ))}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          className="flex items-end gap-2 rounded-3xl border-2 border-input bg-card p-1.5 pl-4 shadow-soft focus-within:border-primary"
        >
          <label htmlFor="chat-input" className="sr-only">
            Nachricht an Pie
          </label>
          <textarea
            id="chat-input"
            ref={textarea}
            value={input}
            rows={1}
            maxLength={8000}
            placeholder={meta.placeholder}
            onChange={(event) => {
              setInput(event.target.value);
              resize();
            }}
            onKeyDown={(event) => {
              // Enter sendet am Laptop; am Handy macht Enter einen Zeilenumbruch.
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
                event.preventDefault();
                submit();
              }
            }}
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-[0.95rem] leading-relaxed placeholder:text-muted-foreground/70 focus:outline-none"
          />
          {streaming ? (
            <Button type="button" size="icon" variant="secondary" aria-label="Antwort stoppen" onClick={() => controller.current?.abort()} className="rounded-full">
              <Square className="fill-current" aria-hidden="true" />
            </Button>
          ) : (
            <Button type="submit" size="icon" aria-label="Senden" disabled={!canSend} className="rounded-full">
              <ArrowUp aria-hidden="true" />
            </Button>
          )}
        </form>
        <p className="mt-1.5 text-center text-[0.7rem] text-muted-foreground">Pie kann sich irren – prüf Wichtiges in deinen Unterlagen nach.</p>
      </div>

      {/* ── Frühere Chats ── */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Frühere Chats</DialogTitle>
            <DialogDescription>
              {subject.emoji} {subject.name}
            </DialogDescription>
          </DialogHeader>
          <Button variant="secondary" onClick={newChat} className="mb-3 w-full">
            <MessageSquarePlus aria-hidden="true" />
            Neuer Chat
          </Button>
          {threads.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">Noch keine gespeicherten Chats.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {threads.map((thread) => (
                <li key={thread.id} className="flex items-center gap-1">
                  <Link
                    href={`/faecher/${subject.id}/chat?t=${thread.id}`}
                    onClick={() => setHistoryOpen(false)}
                    className={cn(
                      "min-w-0 flex-1 truncate rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-muted",
                      thread.id === threadId && "bg-secondary text-secondary-foreground",
                    )}
                  >
                    {thread.title}
                  </Link>
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={`Chat „${thread.title}“ löschen`}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    }
                    title="Chat löschen?"
                    description={`„${thread.title}“ wird mit allen Nachrichten gelöscht.`}
                    action={() => deleteThreadAction(subject.id, thread.id)}
                    onDone={() => {
                      if (thread.id === threadId) newChat();
                      router.refresh();
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
