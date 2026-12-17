import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { isAnthropicConfigured, serverEnv } from "@/lib/env.server";
import { AiNotConfiguredError, AiOutputError, AiRefusalError, AppError, RateLimitedError } from "@/lib/ai/errors";
import { supportsServerFallback } from "@/lib/ai/models";
import type { TokenUsage } from "@/lib/ai/pricing";

let cached: Anthropic | undefined;

/** Der API-Key wird ausschließlich hier (serverseitig) gelesen. */
export function getAnthropic(): Anthropic {
  if (!isAnthropicConfigured()) throw new AiNotConfiguredError();
  if (!cached) {
    cached = new Anthropic({ apiKey: serverEnv.anthropicApiKey, maxRetries: 2, timeout: 120_000 });
  }
  return cached;
}

export type Effort = "low" | "medium" | "high";

export interface ClaudeRequest {
  model: string;
  system: string | Anthropic.Beta.BetaTextBlockParam[];
  messages: Anthropic.Beta.BetaMessageParam[];
  maxTokens: number;
  effort?: Effort;
  /** JSON-Schema für strukturierte Ausgaben (output_config.format). */
  jsonSchema?: Record<string, unknown>;
  signal?: AbortSignal;
}

export interface ClaudeResult {
  text: string;
  usage: TokenUsage;
  stopReason: string | null;
  /** Modell, das tatsächlich geantwortet hat (kann bei einem Ausweichmodell abweichen). */
  model: string;
}

const FALLBACK_BETA = "server-side-fallback-2026-07-01";

/**
 * Baut die Request-Parameter. Für Sonnet wird das serverseitige Ausweichmodell aktiviert:
 * Lehnt ein Sicherheitsfilter eine (harmlose) Anfrage ab, versucht die API es automatisch
 * auf dem von Anthropic empfohlenen Ersatzmodell. Haiku unterstützt das nicht.
 */
export function buildParams(request: ClaudeRequest): Anthropic.Beta.MessageCreateParamsNonStreaming {
  const params: Anthropic.Beta.MessageCreateParamsNonStreaming = {
    model: request.model,
    max_tokens: request.maxTokens,
    system: request.system,
    messages: request.messages,
    output_config: {
      effort: request.effort ?? "medium",
      ...(request.jsonSchema ? { format: { type: "json_schema" as const, schema: request.jsonSchema } } : {}),
    },
  };
  if (supportsServerFallback(request.model)) {
    params.betas = [FALLBACK_BETA];
    params.fallbacks = "default";
  }
  return params;
}

export function toTokenUsage(usage: {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}): TokenUsage {
  return {
    inputTokens: usage.input_tokens ?? 0,
    outputTokens: usage.output_tokens ?? 0,
    cacheCreationTokens: usage.cache_creation_input_tokens ?? 0,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
  };
}

/**
 * Text der Antwort. Hat ein Ausweichmodell übernommen (Block vom Typ "fallback"),
 * zählt nur der Text NACH der letzten Übergabe – der abgebrochene Anfang wird verworfen.
 */
export function textFromContent(content: ReadonlyArray<{ type: string; text?: string }>): string {
  let start = 0;
  content.forEach((block, index) => {
    if (block.type === "fallback") start = index + 1;
  });
  return content
    .slice(start)
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text as string)
    .join("");
}

/** Übersetzt SDK-Fehler in freundliche Meldungen. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AppError("Der Claude-API-Key wird nicht akzeptiert. Bitte prüfe ANTHROPIC_API_KEY.", 503, "ai_auth");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new RateLimitedError("Bei Claude ist gerade viel los. Bitte versuch es in einer Minute noch einmal.");
  }
  if (error instanceof Anthropic.APIUserAbortError) {
    return new AppError("Abgebrochen.", 499, "aborted");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new AppError("Pie erreicht Claude gerade nicht. Prüf bitte deine Verbindung und versuch es erneut.", 503, "ai_connection");
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new AppError("Diese Anfrage konnte Claude nicht verarbeiten (zu lang oder ungültig).", 400, "ai_bad_request");
  }
  if (error instanceof Anthropic.APIError) {
    return new AppError("Claude hat gerade Schluckauf. Bitte versuch es gleich noch einmal.", 502, "ai_error");
  }
  return new AppError("Da ist etwas schiefgegangen. Bitte versuch es noch einmal.", 500, "unknown");
}

/**
 * Eine vollständige Antwort holen. Intern wird gestreamt (keine HTTP-Timeouts bei
 * längeren Ausgaben) und mit finalMessage() eingesammelt.
 */
export async function callClaude(request: ClaudeRequest): Promise<ClaudeResult> {
  const client = getAnthropic();
  const run = async (req: ClaudeRequest): Promise<ClaudeResult> => {
    const stream = client.beta.messages.stream(buildParams(req), { signal: req.signal });
    const message = await stream.finalMessage();
    if (message.stop_reason === "refusal") throw new AiRefusalError();
    return {
      text: textFromContent(message.content),
      usage: toTokenUsage(message.usage),
      stopReason: message.stop_reason,
      model: message.model,
    };
  };

  try {
    return await run(request);
  } catch (error) {
    // Sollte die API das JSON-Schema nicht akzeptieren, einmal ohne Schema versuchen –
    // die Antwort wird ohnehin mit zod geprüft.
    if (request.jsonSchema && error instanceof Anthropic.BadRequestError) {
      try {
        return await run({ ...request, jsonSchema: undefined });
      } catch (second) {
        throw toAppError(second);
      }
    }
    throw toAppError(error);
  }
}

export { AiOutputError };
