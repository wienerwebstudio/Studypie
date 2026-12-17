/** Preise in US-Dollar pro 1 Mio. Tokens (Stand: November 2026). */
export interface ModelPrice {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
}

const PRICES: Array<{ match: string; price: ModelPrice }> = [
  { match: "claude-sonnet-5", price: { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 } },
  { match: "claude-haiku-5", price: { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 } },
  { match: "claude-opus-5", price: { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 } },
  { match: "claude-opus-4", price: { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 } },
  { match: "claude-sonnet-4", price: { input: 3, output: 15, cacheWrite: 3.75, cacheRead: 0.3 } },
  { match: "claude-haiku-4", price: { input: 1, output: 5, cacheWrite: 1.25, cacheRead: 0.1 } },
  { match: "voyage", price: { input: 0.06, output: 0, cacheWrite: 0, cacheRead: 0 } },
];

const FALLBACK_PRICE: ModelPrice = { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 };

export function priceFor(model: string): ModelPrice {
  return PRICES.find((entry) => model.startsWith(entry.match))?.price ?? FALLBACK_PRICE;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheCreationTokens: number;
  cacheReadTokens: number;
}

export const EMPTY_USAGE: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheCreationTokens: 0, cacheReadTokens: 0 };

export function totalTokens(usage: TokenUsage): number {
  return usage.inputTokens + usage.outputTokens + usage.cacheCreationTokens + usage.cacheReadTokens;
}

export function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheCreationTokens: a.cacheCreationTokens + b.cacheCreationTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
  };
}

export function estimateCostUsd(model: string, usage: TokenUsage): number {
  const price = priceFor(model);
  const cost =
    (usage.inputTokens * price.input +
      usage.outputTokens * price.output +
      usage.cacheCreationTokens * price.cacheWrite +
      usage.cacheReadTokens * price.cacheRead) /
    1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}

export function formatUsd(value: number): string {
  if (value > 0 && value < 0.01) return "< 0,01 $";
  return `${value.toFixed(2).replace(".", ",")} $`;
}

export function formatTokens(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1).replace(".", ",")} Mio.`;
  if (value >= 10_000) return `${Math.round(value / 1000)} Tsd.`;
  return new Intl.NumberFormat("de-AT").format(value);
}
