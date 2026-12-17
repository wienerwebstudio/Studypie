import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BudgetExceededError } from "@/lib/ai/errors";
import { estimateCostUsd, totalTokens, type TokenUsage } from "@/lib/ai/pricing";
import type { UsageRow } from "@/lib/types";

/** Beginn des laufenden Abrechnungsmonats (UTC). */
export function monthStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export interface MonthlyUsage {
  rows: UsageRow[];
  totalTokens: number;
  totalCostUsd: number;
  requests: number;
}

export async function getMonthlyUsage(supabase: SupabaseClient, now: Date = new Date()): Promise<MonthlyUsage> {
  const { data, error } = await supabase.rpc("get_usage_summary", { p_since: monthStart(now).toISOString() });
  if (error) throw new Error(`Verbrauch konnte nicht geladen werden: ${error.message}`);
  const rows = ((data ?? []) as UsageRow[]).map((row) => ({
    ...row,
    input_tokens: Number(row.input_tokens),
    output_tokens: Number(row.output_tokens),
    cache_creation_tokens: Number(row.cache_creation_tokens),
    cache_read_tokens: Number(row.cache_read_tokens),
    total_tokens: Number(row.total_tokens),
    cost_usd: Number(row.cost_usd),
    requests: Number(row.requests),
  }));
  return {
    rows,
    totalTokens: rows.reduce((sum, row) => sum + row.total_tokens, 0),
    totalCostUsd: rows.reduce((sum, row) => sum + row.cost_usd, 0),
    requests: rows.reduce((sum, row) => sum + row.requests, 0),
  };
}

/** Wirft BudgetExceededError, wenn das Monatslimit der Nutzerin erreicht ist. */
export async function assertWithinBudget(supabase: SupabaseClient, userId: string): Promise<void> {
  const [{ data: profile }, usage] = await Promise.all([
    supabase.from("profiles").select("monthly_token_limit").eq("id", userId).maybeSingle(),
    getMonthlyUsage(supabase),
  ]);
  const limit = Number((profile as { monthly_token_limit: number } | null)?.monthly_token_limit ?? 5_000_000);
  if (usage.totalTokens >= limit) throw new BudgetExceededError();
}

/** Schreibt jede KI-Anfrage ins Verbrauchsprotokoll. Fehler hier dürfen die Antwort nicht verhindern. */
export async function logUsage(
  supabase: SupabaseClient,
  entry: { feature: string; model: string; usage: TokenUsage },
): Promise<void> {
  if (totalTokens(entry.usage) === 0) return;
  const { error } = await supabase.from("ai_usage").insert({
    feature: entry.feature,
    model: entry.model,
    input_tokens: entry.usage.inputTokens,
    output_tokens: entry.usage.outputTokens,
    cache_creation_tokens: entry.usage.cacheCreationTokens,
    cache_read_tokens: entry.usage.cacheReadTokens,
    cost_usd: estimateCostUsd(entry.model, entry.usage),
  });
  if (error) console.error("[studypie] Verbrauch konnte nicht protokolliert werden:", error.message);
}
