/// <reference path="../supabase/functions/_shared/deno.d.ts" />
// The desk's site editor: the home page order he sets, the live preview's messages, and the
// editor page itself rendered from desk data.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { homeSections, profileSettings, shapePublicSite } from "../supabase/functions/_shared/publicSite";
import { HOME_SECTION_IDS } from "../supabase/functions/_shared/publicTypes";
import { patchProfile } from "../supabase/functions/api/handlers/deskAi";
import type { Ctx } from "../supabase/functions/_shared/auth";
import PublicApp from "../src/public/PublicApp";
import { FIXTURE } from "../src/public/fixture";
import { safeLivePath } from "../src/public/live";
import type { PublicSite } from "../src/public/types";

const base = { authors: ["Chris Miller"], author_unknown: false, isbn: null, edition: null, topics: [], cover_url: null, description: null, recommended_by: null, why_read: null, notes: null, archived_at: null, version: 1, created_at: "2026-01-01", updated_at: "2026-11-01", public_hidden: false, favorite: false, review: null, review_headline: null, key_ideas: [], review_published_at: null, review_placeholder: false, queue_rank: null, started_on: null, finished_on: null, rating: null };
const books = [
  { ...base, id: "1", title: "Chip War: The Fight for the World's Most Critical Technology", library_status: "finished", finished_on: "2026-11-20", rating: 9, review: "Half written", favorite: true },
  { ...base, id: "2", title: "Poor Charlie's Almanack", authors: ["Charlie Munger"], library_status: "reading", started_on: "2026-10-01" },
  { ...base, id: "3", title: "The Outsiders", authors: ["William Thorndike"], library_status: "want_to_read", queue_rank: 1 },
  { ...base, id: "4", title: "Secret Book", library_status: "finished", public_hidden: true },
  { ...base, id: "5", title: "Focus", library_status: "reading", started_on: "2026-12-01", review_placeholder: true },
];
const journal = [{ id: "j1", title: "Reading ten books at once", body: "Text", book_id: null, published_at: "2026-11-02T00:00:00Z", archived_at: null, version: 1, created_at: "2026-11-01", updated_at: "2026-11-01" }];
const profile = { name: "Nithin's Nightstand", tagline: "Books I've read.", ai_daily_cap_usd: 5, ai_public_enabled: false, home_sections: [{ id: "journal", shown: true }, { id: "reviews", shown: false }] };

vi.mock("../src/lib/supabase", () => ({ API_BASE: "", SUPABASE_URL: "", supabase: { auth: { getSession: async () => ({ data: {} }) } } }));
vi.mock("../src/lib/cache", () => ({
  invalidate: () => {},
  useQuery: (key: string | null) => ({
    data: key === "books:all" ? { items: books } : key === "journal:active" ? { items: journal } : key === "ai:profile" ? profile : undefined,
    error: null,
    loading: false,
    refresh: async () => {},
  }),
}));

const quiet = <T,>(fn: () => T): T => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  try { return fn(); } finally { spy.mockRestore(); }
};

describe("home page sections", () => {
  it("are every section once, in the stored order, with any missing one added at the end", () => {
    expect(homeSections(undefined).map((s) => s.id)).toEqual([...HOME_SECTION_IDS]);
    const got = homeSections([{ id: "stats", shown: false }, { id: "reviews" }, { id: "stats", shown: true }, { id: "nope", shown: true }, "junk"]);
    expect(got[0]).toEqual({ id: "stats", shown: false });
    expect(got[1]).toEqual({ id: "reviews", shown: true });
    expect(got.map((s) => s.id).sort()).toEqual([...HOME_SECTION_IDS].sort());
    expect(got.slice(2).map((s) => s.id)).toEqual(HOME_SECTION_IDS.filter((id) => id !== "stats" && id !== "reviews"));
  });

  it("go into the public payload as the shown ids, in order", () => {
    const site = shapePublicSite({ books: [], journal: [], profile: { home_sections: [{ id: "ask", shown: true }, { id: "reviews", shown: false }] }, aiAvailable: true });
    expect(site.home?.sections?.[0]).toBe("ask");
    expect(site.home?.sections).not.toContain("reviews");
    expect(site.home?.sections).toHaveLength(HOME_SECTION_IDS.length - 1);
    expect(profileSettings({}).home_sections.every((s) => s.shown)).toBe(true);
  });

  it("lay out the public home page in his order, leaving out hidden ones", () => {
    const render = (site: PublicSite) => quiet(() => renderToString(createElement(MemoryRouter, { initialEntries: ["/"] }, createElement(PublicApp, { initialSite: site }))));
    const usual = render(FIXTURE);
    expect(usual.indexOf('id="nn-reviews"')).toBeLessThan(usual.indexOf('id="nn-journal"'));
    const moved = render({ ...FIXTURE, home: { lead_slug: null, review_slug: null, sections: ["journal", "reviews", "recent"] } });
    expect(moved.indexOf('id="nn-journal"')).toBeGreaterThan(-1);
    expect(moved.indexOf('id="nn-journal"')).toBeLessThan(moved.indexOf('id="nn-reviews"'));
    expect(moved.indexOf('id="nn-reviews"')).toBeLessThan(moved.indexOf('id="nn-recent"'));
    expect(moved).not.toContain('id="nn-stats"');
    expect(moved).not.toContain('id="nn-next"');
    // The lead always stays on top.
    expect(moved.indexOf('id="nn-lead-title"')).toBeLessThan(moved.indexOf('id="nn-journal"'));
  });
});

describe("PATCH /v1/public-profile home_sections", () => {
  beforeEach(() => vi.stubGlobal("Deno", { env: { get: () => undefined } }));
  afterEach(() => vi.unstubAllGlobals());
  const db = {
    from() {
      let payload: unknown;
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: () => chain,
        update: (p: unknown) => { payload = p; return chain; },
        maybeSingle: async () => (payload ? { data: payload, error: null } : { data: { time_zone: "UTC", public_profile: { name: "N" } }, error: null }),
      };
      return chain;
    },
  };
  const ctx = { ownerId: "owner", principal: "session", source: "website", requestId: "t", scopes: new Set(["read", "admin"]), db } as unknown as Ctx;
  const url = new URL("https://app.example/v1/public-profile");
  const call = (body: Record<string, unknown>) => patchProfile(ctx, {}, body, url, new Request(url));

  it("saves the order and fills in the rest", async () => {
    const res = await call({ home_sections: [{ id: "journal", shown: false }] });
    const saved = (res.body as { home_sections: { id: string; shown: boolean }[]; name: string });
    expect(saved.name).toBe("N");
    expect(saved.home_sections[0]).toEqual({ id: "journal", shown: false });
    expect(saved.home_sections).toHaveLength(HOME_SECTION_IDS.length);
  });

  it("refuses anything else", async () => {
    await expect(call({ home_sections: "reviews" })).rejects.toMatchObject({ status: 422 });
    await expect(call({ home_sections: [{ id: "<script>", shown: true }] })).rejects.toMatchObject({ status: 422 });
    await expect(call({ home_sections: [{ id: "reviews", shown: "yes" }] })).rejects.toMatchObject({ status: 422 });
  });
});

describe("live preview", () => {
  it("only goes to pages of the public site", () => {
    expect(safeLivePath("/books")).toBe("/books");
    expect(safeLivePath("/books/chip-war/review")).toBe("/books/chip-war/review");
    expect(safeLivePath("//evil.example")).toBeNull();
    expect(safeLivePath("https://evil.example")).toBeNull();
    expect(safeLivePath("/desk/public")).toBeNull();
    expect(safeLivePath("/javascript:alert(1)")).toBeNull();
    expect(safeLivePath(42)).toBeNull();
  });

  it("a normal page load is not the preview", async () => {
    const { isLivePreview } = await import("../src/public/live");
    expect(isLivePreview).toBe(false);
  });
});

describe("site editor page", () => {
  it("puts every public-site control on one page, beside the preview", async () => {
    const { SiteEditor } = await import("../src/desk/SiteEditor");
    const { ToastProvider } = await import("../src/components/Toast");
    const html = quiet(() => renderToString(createElement(MemoryRouter, null, createElement(ToastProvider, null, createElement(SiteEditor))))).replace(/<!-- -->/g, "");
    expect(html).toContain("Edit the public site");
    for (const part of ["Top of the home page", "Home page order", "Favourites (1)", "The next ten", "Reading now", "Reviews", "Hidden books (1)", "Site name, tagline and Ask", "Journal"]) expect(html).toContain(part);
    // His order comes first, the hidden part says so.
    expect(html.indexOf("From the journal")).toBeLessThan(html.indexOf("Reviews and ratings"));
    expect(html).toMatch(/Reviews and ratings<\/button><span class="small muted"> · hidden/);
    // Focus is marked "review coming"; the hidden book is listed with a Show button.
    expect(html).toContain("Marked “review coming”");
    expect(html).toContain("Secret Book");
    // The preview frame loads the public site in live mode.
    expect(html).toContain('src="/?live=1"');
    expect(html).toContain('title="Live preview of the public site"');
    // No review text is written here.
    expect(html).not.toContain("Half written");
  });
});
