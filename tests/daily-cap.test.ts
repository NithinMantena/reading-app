import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { capDay, reserveDailyCap, settleDailyCap } from "../supabase/functions/_shared/pipeline/budget";

function fakeDb(answer: { data: unknown; error: unknown }) {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const db = {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      return answer;
    },
  } as unknown as SupabaseClient;
  return { db, calls };
}

describe("app-wide daily AI cap for article finds", () => {
  it("uses the owner's local day as the boundary", () => {
    // 04:30 UTC on Dec 12 is still Dec 11 in Chicago.
    expect(capDay("America/Chicago", new Date("2026-12-12T04:30:00Z"))).toBe("2026-12-11");
    expect(capDay("Not/AZone", new Date("2026-12-12T04:30:00Z"))).toBe("2026-12-12");
  });

  it("reserves a discovery run against the shared ledger", async () => {
    const { db, calls } = fakeDb({ data: "res-1", error: null });
    const id = await reserveDailyCap(db, "owner", "America/Chicago", 0.35, 5);
    expect(id).toBe("res-1");
    expect(calls[0].fn).toBe("ai_reserve");
    expect(calls[0].args).toMatchObject({ p_owner: "owner", p_surface: "discovery", p_estimate: 0.35, p_cap: 5 });
  });

  it("refuses the run when today's cap has no room", async () => {
    const { db } = fakeDb({ data: null, error: null });
    await expect(reserveDailyCap(db, "owner", "America/Chicago", 0.35, 5)).rejects.toThrow(/Daily AI budget/);
  });

  it("settles at the real cost and never throws", async () => {
    const { db, calls } = fakeDb({ data: null, error: null });
    const ledger = { estimatedUsd: 0.35, actualUsd: 0.12, calls: [{ purpose: "rank", model: "m", input: 1000, output: 200, cacheRead: 0, usd: 0.12, at: "" }], fetches: 0, searches: 0 };
    await settleDailyCap(db, "res-1", ledger, "m", true);
    expect(calls[0]).toMatchObject({ fn: "ai_settle", args: { p_id: "res-1", p_usd: 0.12, p_input: 1000, p_output: 200, p_ok: true } });
    await settleDailyCap(db, undefined, ledger, "m", true);
    expect(calls).toHaveLength(1);
    const broken = { rpc: async () => { throw new Error("down"); } } as unknown as SupabaseClient;
    await expect(settleDailyCap(broken, "res-1", ledger, "m", false)).resolves.toBeUndefined();
  });
});
