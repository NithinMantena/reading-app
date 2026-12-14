/// <reference path="../supabase/functions/_shared/deno.d.ts" />
import { describe, expect, it } from "vitest";
import { githubLoginOf, isOwnerUser } from "../supabase/functions/_shared/auth";
import { visitorAddress } from "../supabase/functions/api/handlers/public";
import { looksLikeSite } from "../src/public/api";
import { FIXTURE } from "../src/public/fixture";

// deno-lint-ignore no-explicit-any
const user = (over: any) => ({ id: "u-1", user_metadata: {}, identities: [], ...over });

describe("owner check", () => {
  const owner = { login: "NithinMantena", userId: null as string | null };
  const github = (name: string) => [{ provider: "github", identity_data: { user_name: name } }];

  it("ignores user_metadata, which anyone can set on their own account", () => {
    const attacker = user({ user_metadata: { user_name: "NithinMantena", preferred_username: "NithinMantena" }, identities: [{ provider: "email", identity_data: {} }] });
    expect(githubLoginOf(attacker)).toBe("");
    expect(isOwnerUser(attacker, owner)).toBe(false);
  });

  it("accepts the owner's GitHub identity before the account is pinned", () => {
    expect(isOwnerUser(user({ identities: github("nithinmantena") }), owner)).toBe(true);
    expect(isOwnerUser(user({ identities: github("someone-else") }), owner)).toBe(false);
  });

  it("once pinned, only that exact account counts", () => {
    const pinned = { login: "NithinMantena", userId: "u-owner" };
    expect(isOwnerUser(user({ id: "u-owner", identities: github("NithinMantena") }), pinned)).toBe(true);
    expect(isOwnerUser(user({ id: "u-other", identities: github("NithinMantena") }), pinned)).toBe(false);
  });
});

describe("visitor address for the Ask throttle", () => {
  const req = (h: Record<string, string>) => new Request("https://x.test/", { headers: h });
  it("prefers the edge's own header and cannot be steered by a forged X-Forwarded-For", () => {
    expect(visitorAddress(req({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9" }))).toBe("1.1.1.1");
    expect(visitorAddress(req({ "x-forwarded-for": "9.9.9.9, 2.2.2.2" }))).toBe("2.2.2.2");
    expect(visitorAddress(req({}))).toBe("unknown");
  });
});

describe("stored payload check", () => {
  it("keeps a good copy and drops an old or damaged one", () => {
    expect(looksLikeSite(FIXTURE)).toBe(true);
    expect(looksLikeSite(null)).toBe(false);
    expect(looksLikeSite({ ...FIXTURE, journal: undefined })).toBe(false);
    expect(looksLikeSite({ ...FIXTURE, finished: [{ slug: "x", authors: [], topics: [] }] })).toBe(false);
  });
});

describe("security lockdown (Dec 14)", () => {
  it("counts a whole IPv6 /64 as one visitor", async () => {
    const req = (ip: string) => new Request("https://x.test/", { headers: { "cf-connecting-ip": ip } });
    expect(visitorAddress(req("2001:db8:1:2:aaaa::1"))).toBe(visitorAddress(req("2001:db8:1:2:bbbb::9")));
  });

  it("the honeytoken gets a joke instead of a database lookup", async () => {
    const { authenticate } = await import("../supabase/functions/_shared/auth");
    const req = new Request("https://x.test/v1/me", { headers: { authorization: "Bearer rap_n1ce_try_th1s_1s_a_h0neyp0t" } });
    await expect(authenticate(req, "t")).rejects.toMatchObject({ status: 418, code: "nice_try" });
  });

  it("refuses private and odd destinations for server-side fetches", async () => {
    const { assertPublicHost } = await import("../supabase/functions/_shared/extract");
    for (const u of ["http://[fe90::1]/", "http://[64:ff9b::a00:1]/", "http://[2002:a00:1::]/", "http://198.18.0.1/", "https://example.com:8443/", "https://user:pw@example.com/"]) {
      await expect(assertPublicHost(new URL(u)), u).rejects.toThrow();
    }
  });

  it("CSV export keeps formula-like cells as text and import undoes it", async () => {
    const { readCell } = await import("../supabase/functions/api/handlers/booksCsv");
    expect(readCell("title" as never, "'=HYPERLINK(\"x\")")).toEqual({ value: "=HYPERLINK(\"x\")" });
  });
});
