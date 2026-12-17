import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { callClaude, type Effort } from "@/lib/ai/client";
import { MODELS, type AiFeature } from "@/lib/ai/models";
import {
  documentBlock,
  flashcardsTask,
  GENERATION_SYSTEM_PROMPT,
  overviewTask,
  quizTask,
  summaryTask,
} from "@/lib/ai/prompts";
import {
  flashcardsSchema,
  flashcardsWireSchema,
  quizSchema,
  quizWireSchema,
  salvageFlashcards,
  salvageQuestions,
  summarySchema,
  summaryWireSchema,
  type GeneratedFlashcard,
  type GeneratedQuestion,
  type GeneratedSummary,
} from "@/lib/ai/schemas";
import { generateStructured, retryInstruction } from "@/lib/ai/structured";
import { logUsage } from "@/lib/ai/usage";
import type { CardType, DocumentKind, QuestionType } from "@/lib/types";

export interface SourceChunk {
  chunk_index: number;
  page_from: number | null;
  page_to: number | null;
  heading: string | null;
  content: string;
}

/** Abschnitte als Fließtext mit Seiten-/Folienmarkierungen – daran orientiert sich source_page. */
export function renderChunks(chunks: SourceChunk[], kind: DocumentKind): string {
  const unit = kind === "pptx" ? "Folie" : "Seite";
  const parts: string[] = [];
  let lastPage: number | null = null;
  for (const chunk of [...chunks].sort((a, b) => a.chunk_index - b.chunk_index)) {
    if (chunk.page_from != null && chunk.page_from !== lastPage) {
      const range = chunk.page_to != null && chunk.page_to !== chunk.page_from ? `${chunk.page_from}–${chunk.page_to}` : `${chunk.page_from}`;
      parts.push(`[${unit} ${range}]`);
      lastPage = chunk.page_to ?? chunk.page_from;
    }
    parts.push(chunk.content);
  }
  return parts.join("\n\n");
}

interface TaskContext {
  supabase: SupabaseClient;
  feature: AiFeature;
  title: string;
  body: string;
  signal?: AbortSignal;
}

async function runTask<S extends z.ZodType, W extends z.ZodType>(
  context: TaskContext,
  options: {
    task: string;
    schema: S;
    wire: W;
    maxTokens: number;
    effort?: Effort;
    salvage?: (value: unknown) => z.infer<S> | null;
  },
): Promise<z.infer<S>> {
  const model = MODELS.main;
  // Stabiler Präfix (Regeln + Unterlage) wird gecacht: Zusammenfassung, Karten und Quiz
  // zum selben Abschnitt zahlen die Unterlage nur einmal voll.
  const system: Anthropic.Beta.BetaTextBlockParam[] = [
    { type: "text", text: GENERATION_SYSTEM_PROMPT },
    { type: "text", text: documentBlock(context.title, context.body), cache_control: { type: "ephemeral" } },
  ];
  const jsonSchema = zodOutputFormat(options.wire).schema as Record<string, unknown>;

  try {
    const result = await generateStructured({
      schema: options.schema,
      salvage: options.salvage,
      request: async (retry) => {
        const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: options.task }];
        if (retry) {
          messages.push({ role: "assistant", content: retry.previous || "(leer)" });
          messages.push({ role: "user", content: retryInstruction(retry) });
        }
        const response = await callClaude({
          model,
          system,
          messages,
          maxTokens: options.maxTokens,
          effort: options.effort ?? "medium",
          jsonSchema,
          signal: context.signal,
        });
        return { text: response.text, usage: response.usage, stopReason: response.stopReason, model: response.model };
      },
    });
    await logUsage(context.supabase, { feature: context.feature, model: result.model || model, usage: result.usage });
    return result.data;
  } catch (error) {
    const usage = (error as { usage?: Parameters<typeof logUsage>[1]["usage"] }).usage;
    if (usage) await logUsage(context.supabase, { feature: context.feature, model, usage });
    throw error;
  }
}

export function generateSummary(context: Omit<TaskContext, "feature">, options: { partLabel?: string }): Promise<GeneratedSummary> {
  return runTask(
    { ...context, feature: "summary" },
    { task: summaryTask(options), schema: summarySchema, wire: summaryWireSchema, maxTokens: 8000 },
  );
}

export function generateOverview(context: Omit<TaskContext, "feature">): Promise<GeneratedSummary> {
  return runTask(
    { ...context, feature: "summary" },
    { task: overviewTask(), schema: summarySchema, wire: summaryWireSchema, maxTokens: 8000 },
  );
}

export async function generateFlashcards(
  context: Omit<TaskContext, "feature">,
  options: { count: number; types: CardType[]; avoid: string[]; partLabel?: string },
): Promise<GeneratedFlashcard[]> {
  const data = await runTask(
    { ...context, feature: "flashcards" },
    {
      task: flashcardsTask(options),
      schema: flashcardsSchema,
      wire: flashcardsWireSchema,
      maxTokens: 12000,
      salvage: salvageFlashcards,
    },
  );
  return data.cards;
}

export async function generateQuiz(
  context: Omit<TaskContext, "feature">,
  options: { count: number; types: QuestionType[]; avoid: string[]; partLabel?: string },
): Promise<GeneratedQuestion[]> {
  const data = await runTask(
    { ...context, feature: "quiz" },
    {
      task: quizTask(options),
      schema: quizSchema,
      wire: quizWireSchema,
      maxTokens: 12000,
      salvage: salvageQuestions,
    },
  );
  return data.questions;
}
