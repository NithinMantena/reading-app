import { describe, expect, it } from "vitest";
import { isbnCover, suggestTopics, tidyCandidates, tidyCounts } from "../src/desk/tidy";
import type { Book } from "../src/lib/types";

const book = (over: Partial<Book>): Book => ({
  id: over.id ?? "x", title: "T", authors: [], author_unknown: false, isbn: null, edition: null, topics: [], cover_url: null,
  description: null, recommended_by: null, why_read: null, notes: null, library_status: "finished", archived_at: null,
  version: 1, created_at: "2026-01-01", updated_at: "2026-01-01", ...over,
});

describe("tidy details", () => {
  it("lists live books missing a cover or topics, finished first", () => {
    const books = [
      book({ id: "a", title: "B wish", library_status: "want_to_read" }),
      book({ id: "b", title: "A done", cover_url: "c", topics: ["X"] }),
      book({ id: "c", title: "C done" }),
      book({ id: "d", title: "Archived", archived_at: "2026-02-01" }),
      book({ id: "e", title: "Abandoned", library_status: "abandoned" as Book["library_status"] }),
    ];
    expect(tidyCandidates(books, "cover").map((b) => b.id)).toEqual(["c", "a"]);
    expect(tidyCounts(books)).toEqual({ cover: 2, topics: 2, all: 3 });
  });

  it("offers topics in use first and drops catalogue noise", () => {
    const got = suggestTopics(
      ["Biography", "investment analysis", "Accessible book", "Protected DAISY", "Capitalists and financiers -- United States -- Biography", "nyt:business=2008", "Stockbrokers"],
      ["Investing", "Investment analysis", "Biography"],
      ["Biography"],
    );
    expect(got).toEqual(["Investment analysis", "Stockbrokers"]);
  });

  it("builds an ISBN cover link only for a real ISBN", () => {
    expect(isbnCover("978-0-553-80509-3")).toBe("https://covers.openlibrary.org/b/isbn/9780553805093-M.jpg?default=false");
    expect(isbnCover("12")).toBeNull();
    expect(isbnCover(null)).toBeNull();
  });
});
