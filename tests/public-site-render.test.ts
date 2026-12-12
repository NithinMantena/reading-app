import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";

const base = { authors: ["Chris Miller"], author_unknown: false, isbn: null, edition: null, topics: [], cover_url: null, description: null, recommended_by: null, why_read: null, notes: null, archived_at: null, version: 1, created_at: "2026-01-01", updated_at: "2026-11-01", public_hidden: false, favorite: false, review: null, review_headline: null, key_ideas: [], review_published_at: null, queue_rank: null, started_on: null, finished_on: null, rating: null };
const books = [
  { ...base, id: "1", title: "Chip War: The Fight for the World's Most Critical Technology", library_status: "finished", finished_on: "2026-11-20", rating: 9, review: "Half written", favorite: true },
  { ...base, id: "2", title: "Poor Charlie's Almanack", authors: ["Charlie Munger"], library_status: "reading", started_on: "2026-10-01" },
  { ...base, id: "3", title: "The Outsiders", authors: ["William Thorndike"], library_status: "want_to_read", queue_rank: 1 },
  { ...base, id: "4", title: "Secret Book", library_status: "finished", public_hidden: true },
];
const journal = [{ id: "j1", title: "Reading ten books at once", body: "Text", book_id: null, published_at: "2026-11-02T00:00:00Z", archived_at: null, version: 1, created_at: "2026-11-01", updated_at: "2026-11-01" }];
const profile = { name: "Nithin's Nightstand", tagline: "Books I've read.", ai_daily_cap_usd: 5, ai_public_enabled: false };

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

import { PublicOverview } from "../src/desk/PublicSite";
import { ToastProvider } from "../src/components/Toast";

describe("Public site overview", () => {
  it("shows what visitors see, with links into the desk and out to the public pages", () => {
    const html = renderToString(createElement(MemoryRouter, null, createElement(ToastProvider, null, createElement(PublicOverview)))).replace(/<!-- -->/g, "");
    expect(html).toContain("What visitors see");
    expect(html).toContain("Finished books shown");
    expect(html).toContain("1/10");
    // Desk links
    expect(html).toContain('href="/desk/library/2"');
    expect(html).toContain('href="/desk/library/3"');
    expect(html).toContain('href="/desk/journal/j1"');
    // Public links use the exact slugs
    expect(html).toContain('href="/books/poor-charlies-almanack"');
    expect(html).toContain('href="/up-next/the-outsiders"');
    expect(html).toContain('href="/journal/reading-ten-books-at-once"');
    // Needs-you: Chip War has a draft, the hidden book is counted
    expect(html).toContain("1 draft saved");
    expect(html).toContain("hidden from visitors");
    expect(html).toContain("Ask box:</b> off");
    expect(html).not.toContain("Secret Book");
  });
});
