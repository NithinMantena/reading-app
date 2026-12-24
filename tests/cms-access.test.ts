/// <reference path="../supabase/functions/_shared/deno.d.ts" />
// The owner's CMS signs in with the note Cloudflare Access puts on his requests.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";

const TEAM = "https://restless-limit-97c0.cloudflareaccess.com";
const AUD = "4bcb1e3df72425c5f299fcfb56efb5783e9fedc8005b820050a9b3187540df15";
const b64 = (x: unknown) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
const alg = { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
const sub = "owner-in-access", subHash = createHash("sha256").update(sub).digest("hex");

const pair = await crypto.subtle.generateKey(alg, true, ["sign", "verify"]) as CryptoKeyPair;
const stranger = await crypto.subtle.generateKey(alg, true, ["sign", "verify"]) as CryptoKeyPair;
const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1" };
const note = async (claims: object = {}, head: object = {}, key = pair.privateKey) => {
  const t = `${b64({ alg: "RS256", kid: "k1", ...head })}.${b64({ iss: TEAM, aud: [AUD], sub, exp: Date.now() / 1000 + 600, ...claims })}`;
  return `${t}.${Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(t))).toString("base64url")}`;
};

let asked = 0;
beforeEach(() => {
  asked = 0;
  vi.resetModules();
  vi.stubGlobal("fetch", async (u: string | URL) => {
    expect(String(u)).toBe(`${TEAM}/cdn-cgi/access/certs`);
    asked++;
    return Response.json({ keys: [jwk] });
  });
});
afterEach(() => vi.unstubAllGlobals());
const load = async () => (await import("../supabase/functions/_shared/cmsAccess")).isOwnersCmsNote;

describe("the CMS's Cloudflare sign-in", () => {
  it("opens for the owner, and asks Cloudflare for its keys once", async () => {
    const ok = await load();
    expect(await ok(await note(), subHash)).toBe(true);
    expect(await ok(await note({ aud: AUD }), subHash)).toBe(true);
    expect(asked).toBe(1);
  });

  it("stays shut for anyone else, another app, another team, old notes and no name", async () => {
    const ok = await load();
    const past = Date.now() / 1000 - 5, later = Date.now() / 1000 + 600;
    for (const bad of [{ sub: "someone-else" }, { sub: undefined }, { aud: ["another-app"] }, { aud: undefined }, { iss: "https://evil.cloudflareaccess.com" }, { exp: past }, { exp: undefined }, { exp: "9999999999" }, { nbf: later }]) {
      expect(await ok(await note(bad), subHash), JSON.stringify(bad)).toBe(false);
    }
    // The owner's number in this test is made up, so the real check refuses it as well.
    expect(await ok(await note())).toBe(false);
  });

  it("refuses a note that Cloudflare didn't sign, or that was changed after", async () => {
    const ok = await load();
    expect(await ok(await note({}, {}, stranger.privateKey), subHash)).toBe(false);
    expect(await ok(await note({}, { kid: "k2" }), subHash)).toBe(false);
    expect(await ok(await note({}, { alg: "none" }), subHash)).toBe(false);
    expect(await ok(await note({}, { alg: "HS256" }), subHash)).toBe(false);
    const [h, , s] = (await note({ sub: "someone-else" })).split(".");
    expect(await ok(`${h}.${b64({ iss: TEAM, aud: [AUD], sub, exp: Date.now() / 1000 + 600 })}.${s}`, subHash)).toBe(false);
    for (const junk of ["", "a.b.c", "a.b", "....", `${h}..`]) expect(await ok(junk, subHash)).toBe(false);
  });
});

describe("authenticate with a cms_ note", () => {
  const setUp = async (userId: string | null, fits: boolean) => {
    vi.stubGlobal("Deno", { env: { get: (k: string) => (k === "SUPABASE_URL" ? "https://db.test" : "key") } });
    vi.doMock("@supabase/supabase-js", () => ({ createClient: () => ({
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { github_login: "NithinMantena", user_id: userId } }) }) }) }),
      auth: { getUser: async () => { throw new Error("a cms_ note never goes to Supabase's own sign-in"); } },
    }) }));
    vi.doMock("../supabase/functions/_shared/cmsAccess.ts", () => ({ CMS_PREFIX: "cms_", isOwnersCmsNote: async () => fits }));
    return (await import("../supabase/functions/_shared/auth")).authenticate;
  };
  afterEach(() => { vi.doUnmock("@supabase/supabase-js"); vi.doUnmock("../supabase/functions/_shared/cmsAccess.ts"); });
  const req = () => new Request("https://x.test/v1/me", { headers: { authorization: `Bearer cms_${b64({})}.${b64({ exp: Date.now() / 1000 + 600 })}.x` } });

  it("counts as the owner's own session", async () => {
    const ctx = await (await setUp("u-owner", true))(req(), "r");
    expect(ctx).toMatchObject({ ownerId: "u-owner", principal: "session", source: "website" });
    expect(ctx.scopes.has("admin")).toBe(true);
  });
  it("is refused when the note doesn't fit, or before the owner is known", async () => {
    await expect((await setUp("u-owner", false))(req(), "r")).rejects.toMatchObject({ status: 401 });
    vi.resetModules();
    await expect((await setUp(null, true))(req(), "r")).rejects.toMatchObject({ status: 401 });
  });
});
