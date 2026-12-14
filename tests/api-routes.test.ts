/// <reference path="../supabase/functions/_shared/deno.d.ts" />
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as auth from "../supabase/functions/_shared/auth";

let dispatch: (req: Request) => Response | Promise<Response>;
const ctx: auth.Ctx = {
  ownerId: "11111111-1111-1111-1111-111111111111", principal: "token", source: "openclaw",
  requestId: "test", scopes: new Set(), db: {} as auth.Ctx["db"],
};

beforeAll(async () => {
  vi.stubGlobal("Deno", { env: { get: () => undefined }, serve: (fn: typeof dispatch) => { dispatch = fn; } });
  vi.spyOn(auth, "authenticate").mockImplementation(async () => ctx);
  await import("../supabase/functions/api/index");
});
afterAll(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("MCP-facing route permissions", () => {
  it.each([
    ["GET", "/recommendation-entries/33333333-3333-3333-3333-333333333333", "read"],
    ["POST", "/preferences/interests", "preferences:write"],
    ["DELETE", "/preferences/interests/History%20of%20science", "preferences:write"],
  ])("%s %s requires %s before querying the database", async (method, path, scope) => {
    ctx.scopes = new Set();
    const res = await dispatch(new Request(`https://app.example/functions/v1/api/v1${path}`, { method }));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: "insufficient_scope", details: { scope } } });
  });

  it("requires an idempotency key for a bot interest upsert", async () => {
    ctx.scopes = new Set(["preferences:write"]);
    const res = await dispatch(new Request("https://app.example/functions/v1/api/v1/preferences/interests", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ topic: "History" }),
    }));
    expect(res.status).toBe(428);
    expect(await res.json()).toMatchObject({ error: { code: "idempotency_key_required" } });
  });
});

describe("security lockdown (Dec 14)", () => {
  const url = (p: string) => `https://app.example/functions/v1/api${p}`;

  it.each([
    ["POST", "/v1/import"],
    ["PATCH", "/v1/public-profile"],
    ["DELETE", "/v1/journal/33333333-3333-3333-3333-333333333333"],
  ])("%s %s is website-only (a bot token with every other scope is refused)", async (method, path) => {
    ctx.scopes = new Set(["read", "library:write", "feedback:write", "preferences:write", "generation"]);
    const res = await dispatch(new Request(url(path), { method, headers: { "content-type": "application/json" }, body: method === "DELETE" ? undefined : "{}" }));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: "insufficient_scope", details: { scope: "admin" } } });
  });

  it("refuses oversized bodies on public routes before reading them", async () => {
    const res = await dispatch(new Request(url("/v1/public/ask"), { method: "POST", headers: { "content-length": "999999" }, body: "{}" }));
    expect(res.status).toBe(413);
  });

  it.each(["/v1/admin", "/admin/users", "/.env", "/v1/wp-login.php", "/v1/sql", "/v1/graphql", "/phpmyadmin/index.php"])("decoy %s answers with a joke and a flag", async (p) => {
    const res = await dispatch(new Request(url(p)));
    expect(res.status).toBe(418);
    const text = await res.text();
    expect(text).toMatch(/FLAG\{nightstand_[a-z_]+\}/);
    expect(text).not.toMatch(/supabase|service|SUPABASE_URL|ijwafrfvsojhouebgzkh/i);
  });

  it("the fake admin login hands out the honeytoken", async () => {
    const res = await dispatch(new Request(url("/v1/admin/login"), { method: "POST", body: "{}" }));
    expect(res.status).toBe(200);
    expect((await res.json()).token).toMatch(/^rap_n1ce_try/);
  });

  it("real routes are never treated as decoys", async () => {
    ctx.scopes = new Set();
    for (const p of ["/v1/integration-tokens", "/v1/export", "/v1/me", "/v1/model-settings"]) {
      const res = await dispatch(new Request(url(p)));
      expect(res.status, p).toBe(403);
    }
  });

  it("malformed percent-encoding is a 400, not a crash", async () => {
    ctx.scopes = new Set(["read"]);
    const res = await dispatch(new Request(url("/v1/books/%E0%A4%A")));
    expect(res.status).toBe(400);
  });
});
