/// <reference path="../supabase/functions/_shared/deno.d.ts" />
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { JobRow, RunConfig } from "../supabase/functions/_shared/pipeline/types";

vi.mock("../supabase/functions/_shared/pipeline/setup.ts", async (real) => ({
  ...(await real<object>()), loadModelSetup: async () => ({ config: { provider: "anthropic", main: "claude-opus-5" }, keys: {} }),
}));
vi.mock("../supabase/functions/_shared/pipeline/validate.ts", async (real) => ({ ...(await real<object>()), validateBatch: async () => false }));

beforeEach(() => vi.stubGlobal("Deno", { env: { get: () => undefined } }));
afterEach(() => vi.unstubAllGlobals());

it("hands a half-checked run back to the queue at once, so the next minute continues it", async () => {
  const { runJob } = await import("../supabase/functions/_shared/pipeline/runner");
  const saves: Record<string, unknown>[] = [];
  const db = { from: () => ({ update: (p: Record<string, unknown>) => { saves.push(p); return { eq: async () => ({ error: null }) }; } }) };
  const job = { id: "j", owner_id: "o", kind: "scheduled", horizon: "daily", period_key: "p", stage: "validate", status: "running", attempts: 1, checkpoint: { log: [], window: {}, candidates: [], cursor: 3 } } as unknown as JobRow;
  const result = await runJob(db as never, job, { timeBudgetMs: 30_000 } as RunConfig);
  expect(result).toMatchObject({ status: "queued", stage: "validate" });
  expect(saves.at(-1)).toMatchObject({ status: "queued", locked_at: null, stage: "validate" });
});
