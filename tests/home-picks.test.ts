/// <reference path="../supabase/functions/_shared/deno.d.ts" />
// The top of the public home page: his chosen featured book and review spotlight, with the
// automatic picks (best book of the year; latest review) as the fallback.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { profileSettings, shapePublicSite, type BookRow } from "../supabase/functions/_shared/publicSite";
import { patchProfile } from "../supabase/functions/api/handlers/deskAi";
import type { Ctx } from "../supabase/functions/_shared/auth";
import { automaticLead, homeReviews, pickLead } from "../src/public/lib/books";
import { homePickState } from "../src/desk/homePickState";

let n = 0;
const id = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
function book(over: Partial<BookRow> = {}): BookRow {
  n++;
  return {
    id: id(n), owner_id: "owner", title: `Book ${n}`, authors: [`Author ${n}`], isbn: null, topics: [],
    cover_url: null, description: null, library_status: "finished", archived_at: null, public_hidden: false,
    review_headline: null, review: null, key_ideas: [], review_published_at: null, favorite: false, queue_rank: null,
    created_at: "2026-01-01T00:00:00Z", started_on: null, finished_on: "2026-03-01", rating: null, ...over,
  };
}
const NOW = new Date("2026-12-18T12:00:00Z");
const shape = (books: BookRow[], profile: unknown = null) => shapePublicSite({ books, journal: [], profile, aiAvailable: true, now: NOW });

const best = book({ title: "The Snowball", rating: 9.5, finished_on: "2026-05-01" });
const other = book({ title: "In the Plex", rating: 8, finished_on: "2026-04-01" });
const old = book({ title: "Lying", rating: 10, finished_on: "2023-07-01" });
const reviewNew = book({ title: "Sapiens", rating: 9, finished_on: "2026-02-01", review: "Mine.", review_published_at: "2026-12-10T00:00:00Z" });
const reviewOld = book({ title: "Range", rating: 8, finished_on: "2026-01-10", review: "Also mine.", review_published_at: "2026-06-01T00:00:00Z" });
const placeholder = book({ title: "Chip War", rating: 8.5, finished_on: "2026-12-11", review: "Placeholder", review_placeholder: true, review_published_at: "2026-12-11T00:00:00Z" });
const hidden = book({ title: "Hidden", rating: 9, public_hidden: true });
const reading = book({ title: "Focus", library_status: "reading", finished_on: null, started_on: "2026-12-01" });
const all = [best, other, old, reviewNew, reviewOld, placeholder, hidden, reading];

describe("stored settings", () => {
  it("keeps a book id or null, nothing else", () => {
    expect(profileSettings({}).home_lead_book_id).toBeNull();
    expect(profileSettings({ home_lead_book_id: best.id.toUpperCase() }).home_lead_book_id).toBe(best.id);
    expect(profileSettings({ home_lead_book_id: "drop table", home_review_book_id: 42 })).toMatchObject({ home_lead_book_id: null, home_review_book_id: null });
  });
});

describe("public payload", () => {
  it("is automatic by default", () => {
    const site = shape(all);
    expect(site.home).toMatchObject({ lead_slug: null, review_slug: null });
    expect(pickLead(site, NOW.getTime())).toMatchObject({ reason: "best", year: 2026, book: { title: "The Snowball" } });
    const { books, chosen } = homeReviews(site);
    expect(books.map((b) => b.title)).toEqual(["Sapiens", "Range"]);
    expect(chosen).toBe(false);
  });

  it("uses his chosen featured book, finished or reading", () => {
    const site = shape(all, { home_lead_book_id: old.id });
    expect(pickLead(site, NOW.getTime())).toMatchObject({ reason: "chosen", book: { title: "Lying" } });
    // The year's favourites still follow the automatic pick.
    expect(automaticLead(site, NOW.getTime())?.book.title).toBe("The Snowball");
    expect(pickLead(shape(all, { home_lead_book_id: reading.id }), NOW.getTime())).toMatchObject({ reason: "chosen", book: { title: "Focus", status: "reading" } });
  });

  it("keeps the automatic label when he chooses the book the rule would pick anyway", () => {
    expect(pickLead(shape(all, { home_lead_book_id: best.id }), NOW.getTime())).toMatchObject({ reason: "best", book: { title: "The Snowball" } });
  });

  it("falls back when the chosen book is not on the public site", () => {
    for (const gone of [hidden, book({ archived_at: "2026-12-01T00:00:00Z" }), book({ library_status: "want_to_read" })]) {
      const site = shape([...all, gone], { home_lead_book_id: gone.id });
      expect(site.home?.lead_slug).toBeNull();
      expect(pickLead(site, NOW.getTime())?.book.title).toBe("The Snowball");
    }
  });

  it("puts his chosen review first, but only a written, published one", () => {
    const site = shape(all, { home_review_book_id: reviewOld.id });
    expect(homeReviews(site)).toMatchObject({ chosen: true, books: [{ title: "Range" }, { title: "Sapiens" }] });
    expect(shape(all, { home_review_book_id: placeholder.id }).home?.review_slug).toBeNull();
    expect(shape(all, { home_review_book_id: other.id }).home?.review_slug).toBeNull();
    const draft = book({ title: "Draft", review: "Not yet", review_published_at: null });
    expect(shape([...all, draft], { home_review_book_id: draft.id }).home?.review_slug).toBeNull();
  });

  it("leaks no ids", () => {
    const text = JSON.stringify(shape(all, { home_lead_book_id: old.id, home_review_book_id: reviewOld.id }));
    expect(text).not.toContain("00000000-0000-4000");
  });
});

describe("desk pickers", () => {
  it("lists books on the site and says whether his choice shows", () => {
    const site = shape(all, { home_lead_book_id: hidden.id, home_review_book_id: reviewOld.id });
    const idBySlug = new Map<string, string>();
    for (const b of all) {
      const pub = [...site.finished, ...site.reading_now].find((p) => p.title === b.title.split(":")[0]);
      if (pub) idBySlug.set(pub.slug, b.id);
    }
    const state = homePickState(site, idBySlug, { home_lead_book_id: hidden.id, home_review_book_id: reviewOld.id }, NOW.getTime());
    expect(state.options.reading.map((x) => x.book.title)).toEqual(["Focus"]);
    expect(state.options.finished.map((x) => x.book.title)).not.toContain("Hidden");
    expect(state.options.reviews.map((x) => x.book.title)).toEqual(["Sapiens", "Range"]);
    expect(state.autoLead?.book.title).toBe("The Snowball");
    expect(state.autoReview?.title).toBe("Sapiens");
    expect(state.lead).toEqual({ id: hidden.id, shows: false });
    expect(state.review).toEqual({ id: reviewOld.id, shows: true });
  });
});

describe("PATCH /v1/public-profile", () => {
  beforeEach(() => vi.stubGlobal("Deno", { env: { get: () => undefined } }));
  afterEach(() => vi.unstubAllGlobals());

  function fake(found: boolean) {
    const writes: unknown[] = [];
    const db = {
      from(table: string) {
        let payload: unknown;
        const chain: Record<string, unknown> = {
          select: () => chain,
          eq: () => chain,
          update: (p: unknown) => { payload = p; writes.push(p); return chain; },
          maybeSingle: async () => {
            if (table === "books") return { data: found ? { id: best.id } : null, error: null };
            if (payload) return { data: payload, error: null };
            return { data: { time_zone: "UTC", public_profile: { name: "N", home_lead_book_id: other.id } }, error: null };
          },
        };
        return chain;
      },
    };
    const ctx = { ownerId: "owner", principal: "session", source: "website", requestId: "t", scopes: new Set(["read", "admin"]), db } as unknown as Ctx;
    return { ctx, writes };
  }
  const url = new URL("https://app.example/v1/public-profile");
  const call = (ctx: Ctx, body: Record<string, unknown>) => patchProfile(ctx, {}, body, url, new Request(url));

  it("saves a chosen book and keeps the other settings", async () => {
    const { ctx, writes } = fake(true);
    const res = await call(ctx, { home_review_book_id: best.id });
    expect(res.body).toMatchObject({ name: "N", home_lead_book_id: other.id, home_review_book_id: best.id });
    expect(writes).toHaveLength(1);
  });

  it("goes back to automatic with null", async () => {
    const { ctx } = fake(true);
    expect((await call(ctx, { home_lead_book_id: null })).body).toMatchObject({ home_lead_book_id: null });
  });

  it("refuses something that isn't one of his books", async () => {
    await expect(call(fake(true).ctx, { home_lead_book_id: "nope" })).rejects.toMatchObject({ status: 422 });
    await expect(call(fake(false).ctx, { home_lead_book_id: best.id })).rejects.toMatchObject({ status: 422 });
  });
});
