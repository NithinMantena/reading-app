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
