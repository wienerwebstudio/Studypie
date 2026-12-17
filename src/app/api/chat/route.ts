import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { buildChatContext } from "@/lib/ai/chat";
import { citedSources, historyWindow, supportsMidConversationSystem, type NumberedSource } from "@/lib/ai/chat-context";
import { buildParams, callClaude, getAnthropic, toAppError, toTokenUsage } from "@/lib/ai/client";
import { AppError } from "@/lib/ai/errors";
import { MODELS } from "@/lib/ai/models";
import {
  CHAT_CARDS_SYSTEM_PROMPT,
  CHAT_MODE_INSTRUCTIONS,
  CHAT_MODES,
  CHAT_TITLE_SYSTEM_PROMPT,
  chatCardsTask,
  type ChatMode,
} from "@/lib/ai/prompts";
import { chatCardsSchema, chatCardsWireSchema, salvageChatCards } from "@/lib/ai/schemas";
import { generateStructured, retryInstruction } from "@/lib/ai/structured";
import { assertWithinBudget, logUsage } from "@/lib/ai/usage";
import { parseBody, uuidSchema, withUser } from "@/lib/api";
import { ndjsonResponse, type StreamEvent } from "@/lib/ndjson";
import { CARD_TYPES, type ChatSource, type DraftCard } from "@/lib/types";
import { truncate } from "@/lib/utils";

export const maxDuration = 120;

const bodySchema = z.object({
  subjectId: uuidSchema,
  threadId: uuidSchema.nullable().optional(),
  message: z
    .string()
    .trim()
    .min(1, { error: "Schreib Pie zuerst eine Nachricht." })
    .max(8000, { error: "Die Nachricht ist zu lang (max. 8000 Zeichen)." }),
  mode: z.enum(CHAT_MODES).default("free"),
});

interface StoredMessage {
  role: "user" | "assistant";
  content: string;
}

const REFUSAL_TEXT =
  "Dabei kann ich dir leider nicht helfen. Magst du die Frage anders formulieren oder mir sagen, um welches Thema aus deinen Unterlagen es geht? 💗";

async function makeTitle(supabase: SupabaseClient, message: string, signal: AbortSignal): Promise<string> {
  const fallback = truncate(message.replace(/\s+/g, " "), 48);
  try {
    const result = await callClaude({
      model: MODELS.small,
      system: CHAT_TITLE_SYSTEM_PROMPT,
      messages: [{ role: "user", content: truncate(message, 600) }],
      maxTokens: 400,
      effort: "low",
      signal,
    });
    await logUsage(supabase, { feature: "chat_title", model: result.model || MODELS.small, usage: result.usage });
    const title = result.text.replace(/["„“”«»]/g, "").replace(/[.!?:;\s]+$/, "").split("\n")[0]?.trim() ?? "";
    return title.length >= 2 && title.length <= 80 ? title : fallback;
  } catch {
    return fallback;
  }
}

function toApiMessages(history: StoredMessage[]): Anthropic.Beta.BetaMessageParam[] {
  const windowed = historyWindow(history);
  const start = windowed.findIndex((message) => message.role === "user");
  const usable = start === -1 ? [] : windowed.slice(start);
  return usable
    .filter((message) => message.content.trim().length > 0)
    .map((message) => ({ role: message.role, content: message.content }));
}

/** Chat mit Pie: RAG über die Unterlagen des Fachs, Antwort als Token-Stream (NDJSON). */
export const POST = withUser("chat", async ({ supabase, user, request }) => {
  const body = await parseBody(request, bodySchema);
  await assertWithinBudget(supabase, user.id);

  const { data: subject } = await supabase.from("subjects").select("id, name").eq("id", body.subjectId).maybeSingle();
  if (!subject) throw new AppError("Dieses Fach gibt es nicht (mehr).", 404, "not_found");

  let threadId = body.threadId ?? null;
  let isNewThread = false;
  if (threadId) {
    const { data: thread } = await supabase.from("chat_threads").select("id").eq("id", threadId).eq("subject_id", subject.id).maybeSingle();
    if (!thread) throw new AppError("Diesen Chat gibt es nicht (mehr).", 404, "not_found");
  } else {
    const { data: created, error } = await supabase.from("chat_threads").insert({ subject_id: subject.id }).select("id").single();
    if (error || !created) throw new AppError("Der Chat konnte nicht angelegt werden.", 500, "db_error");
    threadId = (created as { id: string }).id;
    isNewThread = true;
  }

  const { data: historyRows } = await supabase
    .from("chat_messages")
    .select("role, content")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: true })
    .limit(200);
  const history = (historyRows ?? []) as StoredMessage[];

  const { error: insertError } = await supabase
    .from("chat_messages")
    .insert({ thread_id: threadId, role: "user", content: body.message, mode: body.mode });
  if (insertError) throw new AppError("Die Nachricht konnte nicht gespeichert werden.", 500, "db_error");

  const mode: ChatMode = body.mode;
  const previousUserMessages = history.filter((m) => m.role === "user").map((m) => m.content);

  return ndjsonResponse(
    async (send: (event: StreamEvent) => void) => {
      send({ t: "meta", threadId, newThread: isNewThread });

      const titlePromise = isNewThread ? makeTitle(supabase, body.message, request.signal) : null;
      const context = await buildChatContext(supabase, subject as { id: string; name: string }, body.message, previousUserMessages);

      const save = async (content: string, sources: ChatSource[], cards: DraftCard[] | null) => {
        const { data: saved } = await supabase
          .from("chat_messages")
          .insert({ thread_id: threadId, role: "assistant", content, mode, sources, cards })
          .select("id")
          .single();
        const title = titlePromise ? await titlePromise : null;
        await supabase
          .from("chat_threads")
          .update(title ? { title } : { updated_at: new Date().toISOString() })
          .eq("id", threadId as string);
        send({ t: "done", messageId: (saved as { id: string } | null)?.id ?? null, sources, title });
      };

      // ── Modus „Mach Karteikarten daraus“: strukturierte Ausgabe statt Fließtext ──
      if (mode === "flashcards") {
        const cards = await makeCards(supabase, {
          request: body.message,
          history,
          sources: context.sources,
          signal: request.signal,
        });
        const text =
          cards.length === 1
            ? "Ich habe **eine Karteikarte** vorbereitet. Schau sie dir an und übernimm sie in dein Lernset, wenn sie passt. 💗"
            : `Ich habe **${cards.length} Karteikarten** vorbereitet. Schau sie dir an und übernimm in dein Lernset, was dir gefällt. 💗`;
        send({ t: "delta", v: text });
        send({ t: "cards", cards });
        await save(text, [], cards);
        return;
      }

      // ── Normale Antwort als Stream ──
      const userContent = context.messageSources ? `${context.messageSources}\n\n<frage>\n${body.message}\n</frage>` : body.message;
      const messages = toApiMessages(history);
      // Cache-Breakpoint am Ende des bisherigen Verlaufs: der wächst nur hinten an.
      const last = messages[messages.length - 1];
      if (last && typeof last.content === "string") {
        last.content = [{ type: "text", text: last.content, cache_control: { type: "ephemeral" } }];
      }
      const model = MODELS.main;
      const instruction = mode === "free" ? null : CHAT_MODE_INSTRUCTIONS[mode];
      if (instruction && !supportsMidConversationSystem(model)) {
        messages.push({ role: "user", content: `${userContent}\n\n<modus>\n${instruction}\n</modus>` });
      } else {
        messages.push({ role: "user", content: userContent });
        // Betreiber-Hinweis mitten im Gespräch: lässt den gecachten Präfix unangetastet.
        if (instruction) messages.push({ role: "system", content: instruction });
      }

      const client = getAnthropic();
      const stream = client.beta.messages.stream(
        { ...buildParams({ model, system: context.system, messages, maxTokens: 6000, effort: "low" }) },
        { signal: request.signal },
      );

      let text = "";
      let aborted = false;
      let stopReason: string | null = null;
      try {
        for await (const event of stream) {
          if (event.type === "content_block_start" && event.content_block.type === "fallback") {
            // Ein Ausweichmodell übernimmt: bisherigen (abgebrochenen) Text verwerfen.
            text = "";
            send({ t: "reset" });
          } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            text += event.delta.text;
            send({ t: "delta", v: event.delta.text });
          }
        }
        const final = await stream.finalMessage();
        stopReason = final.stop_reason;
        await logUsage(supabase, { feature: "chat", model: final.model || model, usage: toTokenUsage(final.usage) });
      } catch (error) {
        if (error instanceof Anthropic.APIUserAbortError || request.signal.aborted) {
          aborted = true;
        } else {
          throw error;
        }
      }

      if (stopReason === "refusal") {
        text = REFUSAL_TEXT;
        send({ t: "reset" });
        send({ t: "delta", v: text });
      } else if (stopReason === "max_tokens") {
        const note = "\n\n*(Hier musste ich kürzen – schreib einfach „weiter“.)*";
        text += note;
        send({ t: "delta", v: note });
      }

      if (text.trim().length === 0) {
        if (aborted) return;
        throw new AppError("Pie hat gerade keine Antwort hinbekommen. Bitte versuch es noch einmal.", 502, "empty_answer");
      }
      await save(text, citedSources(text, context.sources), null);
    },
    {
      onError: (error) => {
        const appError = toAppError(error);
        if (appError.status >= 500) console.error("[studypie] Chat fehlgeschlagen:", error);
        return { message: appError.message, code: appError.code };
      },
    },
  );
});

async function makeCards(
  supabase: SupabaseClient,
  options: { request: string; history: StoredMessage[]; sources: NumberedSource[]; signal: AbortSignal },
): Promise<DraftCard[]> {
  const model = MODELS.main;
  const conversation = options.history
    .slice(-6)
    .map((message) => `${message.role === "user" ? "Studentin" : "Pie"}: ${truncate(message.content, 3000)}`)
    .join("\n\n");
  const sourcesText =
    options.sources.length > 0
      ? `<quellen>\n${options.sources
          .map((s) => `<quelle n="${s.n}" unterlage="${s.title.replace(/["<>\n]/g, " ")}" stelle="${s.where}">\n${s.content}\n</quelle>`)
          .join("\n")}\n</quellen>`
      : "";
  const task = chatCardsTask({ request: options.request, conversation, sources: sourcesText, types: [...CARD_TYPES] });
  const jsonSchema = zodOutputFormat(chatCardsWireSchema).schema as Record<string, unknown>;

  const result = await generateStructured({
    schema: chatCardsSchema,
    salvage: salvageChatCards,
    request: async (retry) => {
      const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: task }];
      if (retry) {
        messages.push({ role: "assistant", content: retry.previous || "(leer)" });
        messages.push({ role: "user", content: retryInstruction(retry) });
      }
      const response = await callClaude({
        model,
        system: CHAT_CARDS_SYSTEM_PROMPT,
        messages,
        maxTokens: 8000,
        effort: "medium",
        jsonSchema,
        signal: options.signal,
      });
      return { text: response.text, usage: response.usage, stopReason: response.stopReason, model: response.model };
    },
  });
  await logUsage(supabase, { feature: "chat_cards", model: result.model || model, usage: result.usage });

  const byNumber = new Map(options.sources.map((source) => [source.n, source]));
  return result.data.cards.map((card) => {
    const source = card.source != null ? byNumber.get(card.source) : undefined;
    return {
      card_type: card.card_type,
      front: card.front,
      back: card.back,
      explanation: card.explanation,
      source_page: source?.page_from ?? null,
      source_label: source ? (source.where ? `${source.title}, ${source.where}` : source.title) : "Aus dem Chat mit Pie",
      document_id: source?.document_id ?? null,
      saved: false,
    };
  });
}
