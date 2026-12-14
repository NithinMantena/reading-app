import { describe, expect, it } from "vitest";
import { FIXTURE } from "../src/public/fixture";
import { excerptOf, isFreshPreview, mergePreview } from "../src/public/preview";
import type { PublicBook } from "../src/public/types";

const finished = FIXTURE.finished[0];

describe("draft preview overlay", () => {
  it("lays a draft review over the live book without touching other books", () => {
    const draft: PublicBook = { ...finished, review_headline: "Draft headline", review: "Draft body.", key_ideas: ["One"], favorite: true };
    const site = mergePreview(FIXTURE, { kind: "book", book: draft, written_at: "2026-12-11T00:00:00Z" });
    const b = site.finished.find((x) => x.slug === finished.slug)!;
    expect(b.review).toBe("Draft body.");
    expect(b.review_headline).toBe("Draft headline");
    expect(b.key_ideas).toEqual(["One"]);
    expect(b.times_read).toBe(finished.times_read);
    expect(site.finished.length).toBe(FIXTURE.finished.length);
    expect(site.finished.filter((x) => x.slug !== finished.slug)).toEqual(FIXTURE.finished.filter((x) => x.slug !== finished.slug));
    // The live payload object itself is never changed.
    expect(FIXTURE.finished[0].review).toBe(finished.review);
  });

  it("adds a book that is not on the site yet, and puts a draft note first", () => {
    const fresh: PublicBook = { ...finished, slug: "brand-new", title: "Brand New" };
    const withBook = mergePreview(FIXTURE, { kind: "book", book: fresh, written_at: "x" });
    expect(withBook.finished[0].slug).toBe("brand-new");

    const entry = { slug: "a-note", title: "A note", body: "Hello there.", excerpt: "Hello there.", book_slug: null, published_at: "2026-12-11T00:00:00Z" };
    const withNote = mergePreview(FIXTURE, { kind: "journal", entry, written_at: "x" });
    expect(withNote.journal[0]).toEqual(entry);
    expect(withNote.journal.filter((e) => e.slug === "a-note")).toHaveLength(1);
  });

  it("cuts long excerpts at a word", () => {
    const text = "word ".repeat(100);
    const ex = excerptOf(text, 40);
    expect(ex.endsWith("…")).toBe(true);
    expect(ex.length).toBeLessThanOrEqual(41);
    expect(excerptOf("short")).toBe("short");
  });
});

import { answerBlocks } from "../src/public/components/AnswerText";

describe("AI answer text", () => {
  it("turns dash and numbered lines into lists and keeps paragraphs", () => {
    const blocks = answerBlocks("Top rated:\n- Thinking, Fast and Slow\n- Relativity\n\nThen:\n1. One\n2. Two\n\nPlain paragraph\nsoft wrapped.");
    expect(blocks).toEqual([
      { kind: "p", text: "Top rated:" },
      { kind: "ul", items: ["Thinking, Fast and Slow", "Relativity"] },
      { kind: "p", text: "Then:" },
      { kind: "ol", items: ["One", "Two"] },
      { kind: "p", text: "Plain paragraph soft wrapped." },
    ]);
    expect(answerBlocks("")).toEqual([]);
  });
});

describe("draft preview freshness", () => {
  const now = Date.parse("2026-12-14T12:00:00Z");
  it("keeps a draft written within the last day", () => {
    expect(isFreshPreview({ written_at: "2026-12-14T00:00:00Z" }, now)).toBe(true);
  });
  it("ignores a draft older than 24 hours or without a usable timestamp", () => {
    expect(isFreshPreview({ written_at: "2026-12-13T11:59:00Z" }, now)).toBe(false);
    expect(isFreshPreview({ written_at: "not a date" }, now)).toBe(false);
    expect(isFreshPreview({} as { written_at: string }, now)).toBe(false);
  });
});
