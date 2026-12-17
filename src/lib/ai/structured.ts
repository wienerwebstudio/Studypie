import { z } from "zod";
import { AiOutputError } from "@/lib/ai/errors";
import { extractJson, JsonExtractionError } from "@/lib/ai/json";
import { addUsage, EMPTY_USAGE, type TokenUsage } from "@/lib/ai/pricing";

export interface StructuredAttempt {
  text: string;
  usage: TokenUsage;
  stopReason?: string | null;
  model?: string;
}

export interface StructuredResult<T> {
  data: T;
  usage: TokenUsage;
  attempts: number;
  model?: string;
}

export interface StructuredOptions<S extends z.ZodType> {
  schema: S;
  /**
   * Führt die Anfrage aus. Beim zweiten Versuch enthält `feedback` die Fehlerbeschreibung
   * und `previous` die fehlerhafte Antwort – beides gehört in den Prompt.
   */
  request: (retry: { feedback: string; previous: string } | null) => Promise<StructuredAttempt>;
  /** Letzter Ausweg nach zwei Fehlversuchen: brauchbare Teile retten (z. B. einzelne gültige Karten). */
  salvage?: (value: unknown) => z.infer<S> | null;
}

export function describeIssues(error: z.ZodError, limit = 8): string {
  const lines = error.issues.slice(0, limit).map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join(".") : "(Wurzel)";
    return `- ${path}: ${issue.message}`;
  });
  if (error.issues.length > limit) lines.push(`- … und ${error.issues.length - limit} weitere`);
  return lines.join("\n");
}

type ParseOutcome<T> = { ok: true; data: T } | { ok: false; feedback: string; value: unknown };

function parseAttempt<S extends z.ZodType>(schema: S, attempt: StructuredAttempt): ParseOutcome<z.infer<S>> {
  if (attempt.stopReason === "max_tokens") {
    return { ok: false, value: undefined, feedback: "Die Antwort wurde abgeschnitten, weil sie zu lang war. Antworte kürzer (weniger Einträge)." };
  }
  let value: unknown;
  try {
    value = extractJson(attempt.text);
  } catch (error) {
    const message = error instanceof JsonExtractionError ? error.message : "Die Antwort war kein gültiges JSON.";
    return { ok: false, value: undefined, feedback: message };
  }
  const parsed = schema.safeParse(value);
  if (parsed.success) return { ok: true, data: parsed.data };
  return { ok: false, value, feedback: `Das JSON entspricht nicht dem verlangten Format:\n${describeIssues(parsed.error)}` };
}

/**
 * Striktes JSON von Claude holen: Antwort → JSON → zod. Schlägt die Prüfung fehl,
 * wird genau EINMAL mit der Fehlerbeschreibung neu angefragt.
 */
export async function generateStructured<S extends z.ZodType>(options: StructuredOptions<S>): Promise<StructuredResult<z.infer<S>>> {
  const first = await options.request(null);
  let usage = addUsage(EMPTY_USAGE, first.usage);
  const firstOutcome = parseAttempt(options.schema, first);
  if (firstOutcome.ok) return { data: firstOutcome.data, usage, attempts: 1, model: first.model };

  const second = await options.request({ feedback: firstOutcome.feedback, previous: first.text.slice(0, 6000) });
  usage = addUsage(usage, second.usage);
  const secondOutcome = parseAttempt(options.schema, second);
  if (secondOutcome.ok) return { data: secondOutcome.data, usage, attempts: 2, model: second.model };

  if (options.salvage) {
    for (const value of [secondOutcome.value, firstOutcome.value]) {
      if (value === undefined) continue;
      const rescued = options.salvage(value);
      if (rescued !== null) return { data: rescued, usage, attempts: 2, model: second.model };
    }
  }
  const error = new AiOutputError();
  (error as AiOutputError & { usage?: TokenUsage }).usage = usage;
  throw error;
}

/** Text, der beim Wiederholungsversuch an den Prompt angehängt wird. */
export function retryInstruction(retry: { feedback: string; previous: string }): string {
  return `Deine vorige Antwort konnte nicht verarbeitet werden.\n\nProblem:\n${retry.feedback}\n\nBitte antworte noch einmal – ausschließlich mit einem einzigen gültigen JSON-Objekt genau im verlangten Format, ohne Erklärung davor oder danach.`;
}
