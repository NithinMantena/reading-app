import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import type { Book } from "../src/lib/types";

const base = { authors: ["Author"], author_unknown: false, isbn: null, edition: null, topics: [], cover_url: null, description: null, recommended_by: null, why_read: null, notes: null, archived_at: null, version: 1, created_at: "2026-01-01", updated_at: "2026-11-01", library_status: "finished" as const };
const books: Book[] = [
  { ...base, id: "1", title: "The Selfish Gene", authors: ["Richard Dawkins"], rating: 10 },
  { ...base, id: "2", title: "The Nurture Assumption", authors: ["Judith Rich Harris"], rating: 8.5 },
  { ...base, id: "3", title: "Noise", rating: 8 },
  { ...base, id: "4", title: "The Most Important Thing", authors: ["Howard Marks"], rating: 9 },
  { ...base, id: "5", title: "Unrated Book", rating: null },
  { ...base, id: "6", title: "On the wishlist", library_status: "want_to_read", rating: null },
];

vi.mock("../src/lib/supabase", () => ({ API_BASE: "", SUPABASE_URL: "", supabase: { auth: { getSession: async () => ({ data: {} }) } } }));
vi.mock("../src/lib/cache", () => ({
  invalidate: () => {},
  useQuery: () => ({ data: { items: books }, error: null, loading: false, refresh: async () => {} }),
}));

import { RankBooks, RankPair, RankResults, rankPool } from "../src/desk/RankBooks";
import { consistencyReport } from "../src/desk/rankConsistency";
import { ToastProvider } from "../src/components/Toast";

const render = (el: ReturnType<typeof createElement>) =>
  renderToString(createElement(MemoryRouter, null, createElement(ToastProvider, null, el))).replace(/<!-- -->/g, "");

describe("Rank my books page", () => {
  it("ranks finished, not archived books only", () => {
    expect(rankPool([...books, { ...base, id: "7", title: "Archived", archived_at: "2026-01-01" }])).toEqual(["1", "2", "3", "4", "5"]);
  });

  it("renders the page shell while the saved ranking loads", () => {
    const html = render(createElement(RankBooks));
    expect(html).toContain("Rank my books");
    expect(html).toContain("Loading…");
  });

  it("shows a pair with covers, titles and authors but never a rating", () => {
    const html = render(createElement(RankPair, {
      leftBook: books[0], rightBook: books[1], placed: 3, total: 5, choicesLeft: 4, done: 2, fraction: 0.33, canUndo: true,
      onPick: () => {}, onSkip: () => {}, onUndo: () => {},
    }));
    expect(html).toContain("Which did you get more out of?");
    expect(html).toContain("The Selfish Gene");
    expect(html).toContain("Richard Dawkins");
    expect(html).toContain("The Nurture Assumption");
    expect(html).toContain("Skip this pair");
    expect(html).toContain("Undo");
    expect(html).toContain("about 4 left");
    expect(html).toContain('aria-valuenow="33"');
    expect(html).not.toMatch(/Rated|\b10\b|8\.5/);
  });

  it("shows the final order, fine-tuning buttons and the consistency report", () => {
    const order = ["2", "1", "4", "3", "5"];
    const byId = new Map(books.map((b) => [b.id, b]));
    const report = consistencyReport(order, new Map(books.map((b) => [b.id, b.rating ?? null])));
    const html = render(createElement(RankResults, {
      order, byId, report, busyId: null, canUndo: true, onMove: () => {}, onUseSuggested: () => {}, onUndo: () => {},
    }));
    expect(html).toContain("Your ranking");
    expect(html).toContain("Consistency report");
    expect(html).toContain("Spearman");
    expect(html).toContain("Move The Nurture Assumption down");
    expect(html).toContain("Not rated yet (1)");
    expect(html).toContain("Use suggested rating");
    expect(html.indexOf("The Nurture Assumption")).toBeGreaterThan(-1);
  });
});
