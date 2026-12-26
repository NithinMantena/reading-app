// Spend accounting. Prices are USD per million tokens (provider list prices, checked 2026-09-24).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CostLedger, ModelCall } from "./types.ts";

export interface Price { input: number; output: number; cacheRead: number; cacheWrite: number }
export interface Usage { input: number; output: number; cacheRead: number; cacheWrite: number }

export const PRICES: Record<string, Price> = {
  "claude-opus-5": { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
  "claude-sonnet-5": { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
  "claude-haiku-4-5": { input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25 },
  // Haiku 5.5 list price for prompts up to 100K tokens (checked 2026-12-11); cache rates assumed
  // at the usual 0.1x / 1.25x of input.
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-fable-5-1": { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 },
  // Introductory Gemini 3.8 Flash rate; see datedPrice for the 2027 change.
  "gemini-3.8-flash": { input: 0.75, output: 3.75, cacheRead: 0.075, cacheWrite: 0 },
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5, cacheRead: 0.03, cacheWrite: 0 },
  // TypeSafe Jev: $42 per billion input tokens; output is free.
  "jev-latest": { input: 0.042, output: 0, cacheRead: 0, cacheWrite: 0 },
};

/** Prices that change on a known date. */
const DATED: Record<string, { from: string; price: Price }[]> = {
  "gemini-3.8-flash": [{ from: "2027-01-01", price: { input: 1.5, output: 7.5, cacheRead: 0.15, cacheWrite: 0 } }],
};

/** Conservative stand-in for models this table doesn't know. */
const UNKNOWN_FALLBACK = PRICES["claude-opus-5"];

export function priceFor(model: string, at: Date = new Date()): Price | null {
  const key = model.startsWith("jev-") ? "jev-latest" : model;
  const day = at.toISOString().slice(0, 10);
  const dated = (DATED[key] ?? []).filter((d) => d.from <= day).at(-1);
  return dated?.price ?? PRICES[key] ?? null;
}

export function priceCall(model: string, usage: Usage, at: Date = new Date()): number {
  const p = priceFor(model, at) ?? UNKNOWN_FALLBACK;
  return (usage.input * p.input + usage.output * p.output + usage.cacheRead * p.cacheRead + usage.cacheWrite * p.cacheWrite) / 1_000_000;
}

/**
 * Per-run reservation by horizon when the main model is Claude Opus 5, measured against real
 * runs (daily ≈ $0.04–0.16) with headroom. Other models scale by their price relative to Opus.
 */
export const RUN_ESTIMATE_USD: Record<string, number> = {
  daily: 0.35,
  weekly: 0.6,
  monthly: 0.6,
  yearly: 0.9,
  decade: 0.9,
};
const MIN_RUN_ESTIMATE_USD = 0.02;

export function estimateRunUsd(horizon: string, mainModel: string, at: Date = new Date()): number {
  const base = RUN_ESTIMATE_USD[horizon] ?? 0.6;
  const p = priceFor(mainModel, at) ?? UNKNOWN_FALLBACK;
  const opus = PRICES["claude-opus-5"];
  // Output (including thinking) dominates ranker cost; weight it accordingly.
  const ratio = (p.input + 3 * p.output) / (opus.input + 3 * opus.output);
  return Math.round(Math.max(MIN_RUN_ESTIMATE_USD, base * Math.min(ratio, 2)) * 1000) / 1000;
}

export function recordCall(ledger: CostLedger, call: Omit<ModelCall, "at">): void {
  ledger.calls.push({ ...call, at: new Date().toISOString() });
  ledger.actualUsd = Math.round((ledger.actualUsd + call.usd) * 1e6) / 1e6;
}

/** Sum of recorded spend for the current UTC calendar month. */
export async function monthlySpend(db: SupabaseClient, ownerId: string): Promise<number> {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const { data, error } = await db.from("generation_jobs").select("cost").eq("owner_id", ownerId).gte("created_at", start);
  // Never read a failed lookup as "nothing spent": that would let a run past the monthly cap.
  if (error) throw new Error(`Could not check this month's spending (temporary database error): ${error.message}`);
  let total = 0;
  for (const row of data ?? []) {
    const c = row.cost as { actualUsd?: number; actual_usd?: number } | null;
    total += Number(c?.actualUsd ?? c?.actual_usd ?? 0) || 0;
  }
  return total;
}

/** Calendar day in the owner's time zone: the daily AI cap's boundary (discovery and Ask share it). */
export function capDay(timeZone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/**
 * Reserves a discovery run's estimate against the app-wide daily AI cap (the same ledger Ask
 * uses). Returns the reservation id, or throws when today's cap has no room left.
 */
export async function reserveDailyCap(db: SupabaseClient, ownerId: string, timeZone: string, estimateUsd: number, capUsd: number): Promise<string> {
  const day = capDay(timeZone);
  const { data, error } = await db.rpc("ai_reserve", { p_owner: ownerId, p_day: day, p_surface: "discovery", p_estimate: estimateUsd, p_cap: capUsd });
  if (error) throw new Error(`Could not check today's AI budget: ${error.message}`);
  if (!data) throw new Error(`Daily AI budget: today's $${capUsd.toFixed(2)} cap has no room for this run (~$${estimateUsd.toFixed(2)}). It resets at midnight.`);
  return data as string;
}

/** Settles a discovery reservation at the run's real cost. Never throws: the run's own result matters more. */
export async function settleDailyCap(db: SupabaseClient, reservationId: string | undefined, ledger: CostLedger, model: string, ok: boolean): Promise<void> {
  if (!reservationId) return;
  const input = ledger.calls.reduce((s, c) => s + (c.input ?? 0), 0);
  const output = ledger.calls.reduce((s, c) => s + (c.output ?? 0), 0);
  try {
    await db.rpc("ai_settle", { p_id: reservationId, p_usd: ledger.actualUsd, p_model: model, p_input: input, p_output: output, p_ok: ok || ledger.actualUsd > 0 });
  } catch {
    /* the stale-reservation sweep releases it */
  }
}
