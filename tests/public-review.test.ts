// The review pages: /books/:slug/review renders a bespoke design when the registry has one and
// the generic page otherwise, labels placeholder text plainly, never exists for a book without a
// published review, and is linked from everywhere a review is teased.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";
import PublicApp from "../src/public/PublicApp";
import { FIXTURE } from "../src/public/fixture";
import { hasReview, isPlaceholderReview, pickLead, PLACEHOLDER_LABEL, reviewPath, writtenReviews } from "../src/public/lib/books";
import { hasReviewDesign, loadedReviewDesign, loadReviewDesign, reviewDesignSlugs } from "../src/public/reviews";
import type { PublicBook, PublicSite } from "../src/public/types";

function render(path: string, site: PublicSite | null = FIXTURE): string {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    // React separates adjacent text nodes with comment markers; drop them so text reads plainly.
    return renderToString(createElement(MemoryRouter, { initialEntries: [path] }, createElement(PublicApp, { initialSite: site }))).replace(/<!-- -->/g, "");
  } finally {
    spy.mockRestore();
  }
}

/** The label as it appears in HTML, where the apostrophe is escaped. */
const LABEL_HTML = PLACEHOLDER_LABEL.replace("'", "&#x27;");

const chipWar = FIXTURE.reading_now.find((b) => b.slug === "chip-war") as PublicBook;
const withBook = (patch: (b: PublicBook) => PublicBook): PublicSite => ({
  ...FIXTURE,
  reading_now: FIXTURE.reading_now.map(patch),
  finished: FIXTURE.finished.map(patch),
});

// The route loads a bespoke design on demand; in the browser a skeleton shows meanwhile.
beforeAll(async () => {
  await Promise.all(reviewDesignSlugs().map((slug) => loadReviewDesign(slug)));
});

describe("review design registry", () => {
  it("knows Chip War and nothing it was not told about", async () => {
    expect(hasReviewDesign("chip-war")).toBe(true);
    expect(hasReviewDesign("the-farmer-from-merna")).toBe(false);
    expect(hasReviewDesign("toString")).toBe(false);
    expect(hasReviewDesign(null)).toBe(false);
    expect(await loadReviewDesign("the-farmer-from-merna")).toBeNull();
    expect(loadedReviewDesign("the-farmer-from-merna")).toBeNull();
    const mod = await loadReviewDesign("chip-war");
    expect(typeof mod?.default).toBe("function");
    expect(typeof mod?.LeadFlourish).toBe("function");
    expect(loadedReviewDesign("chip-war")).toBe(mod);
  });
});

describe("the fixture's Chip War", () => {
  it("is a book still being read, with a published placeholder review and no rating", () => {
    expect(chipWar).toBeTruthy();
    expect(chipWar.status).toBe("reading");
    expect(chipWar.rating).toBeNull();
    expect(chipWar.key_ideas).toEqual([]);
    expect(hasReview(chipWar)).toBe(true);
    expect(isPlaceholderReview(chipWar)).toBe(true);
    expect(chipWar.review).toMatch(/placeholder/i);
  });
});

describe("review page", () => {
  it("renders the Chip War design for chip-war", () => {
    const html = render("/books/chip-war/review");
    expect(html).toContain('data-design="chip-war"');
    expect(html).toContain("cw-hero");
    expect(html).toContain("cw-wafer");
    expect(html).toContain("cw-traces");
    expect(html).not.toContain('data-design="generic"');
    // The book, as real text.
    expect(html).toMatch(/<h1[^>]*>Chip War<\/h1>/);
    expect(html).toContain("The Fight for the World&#x27;s Most Critical Technology");
    expect(html).toContain("by Chris Miller");
    expect(html).toContain("Reading now");
    expect(html).toContain('alt="Cover of Chip War by Chris Miller"');
    // His headline and text come from the payload.
    expect(html).toContain(chipWar.review_headline as string);
    expect(html).toContain("This is placeholder text, not a review.");
    // Links back to the book and the shelf.
    expect(html).toContain('href="/books/chip-war"');
    expect(html).toContain('href="/books"');
  });

  it("never shows a rating for a book that is still being read", () => {
    const rated = withBook((b) => (b.slug === "chip-war" ? { ...b, rating: 9 } : b));
    for (const html of [render("/books/chip-war/review"), render("/books/chip-war/review", rated).replace(/Rated highly/g, "")]) {
      expect(html).not.toContain("out of 10");
    }
    expect(render("/books/chip-war/review")).not.toContain("nn-rating");
  });

  it("keeps the Chip War art out of the accessibility tree", () => {
    const html = render("/books/chip-war/review");
    for (const cls of ["cw-wafer", "cw-shot", "cw-traces", "cw-fig"]) {
      const tag = new RegExp(`<[a-z]+[^>]*class="${cls}"[^>]*>`).exec(html)?.[0] ?? "";
      expect(tag, cls).toContain('aria-hidden="true"');
    }
    // Captions are plain facts in real text.
    expect(html).toContain("Silicon wafer, 300 mm");
    expect(html).toContain("From wafer to transistor");
  });

  it("shows the placeholder label when the review is flagged, near the top of the review text", () => {
    const html = render("/books/chip-war/review");
    expect(html).toContain(LABEL_HTML);
    const label = html.indexOf(LABEL_HTML);
    expect(label).toBeGreaterThan(html.indexOf(chipWar.review_headline as string));
    expect(label).toBeLessThan(html.indexOf("This is placeholder text, not a review."));
    // A note, not a hidden or screen-reader-only aside.
    expect(html).toMatch(/<p class="nn-placeholder[^"]*" role="note">/);
    expect(html).not.toMatch(/class="[^"]*nn-sr[^"]*"[^>]*>[^<]*Placeholder text\./);
  });

  it("does not show the placeholder label once the review is real", () => {
    const real = withBook((b) => (b.slug === "chip-war" ? { ...b, review_placeholder: false } : b));
    const html = render("/books/chip-war/review", real);
    expect(html).toContain('data-design="chip-war"');
    expect(html).not.toContain(LABEL_HTML);
    expect(html).not.toContain("nn-placeholder");
    // Unflagged reviews elsewhere never carry it either.
    expect(render("/books/the-farmer-from-merna/review")).not.toContain(LABEL_HTML);
    expect(render("/books/the-farmer-from-merna")).not.toContain(LABEL_HTML);
  });

  it("gives a book without a bespoke design the generic page", () => {
    const html = render("/books/the-farmer-from-merna/review");
    expect(html).toContain('data-design="generic"');
    expect(html).toContain('<article class="dxa dxa-post"');
    expect(html).not.toContain("cw-hero");
    // His headline is the page's title, with the book it is on named under it as real text.
    expect(html).toMatch(/<h1[^>]*>Placeholder headline: how a farmer built an insurer<\/h1>/);
    expect(html).toContain("On <cite>The Farmer from Merna</cite> by Karl Schriftgiesser");
    expect(html).toContain("Reviewed by Nithin");
    expect(html).toContain("Placeholder review text for design work only.");
    expect(html).toContain("Key ideas");
    expect(html).toContain("Placeholder idea two");
    expect(html).toContain("min read");
    // Finished and rated: the rating shows here.
    expect(html).toContain("Rated 9 out of 10");
    // The book itself sits beside the review as a card, its cover described.
    expect(html).toContain('<aside class="dxa-card" aria-label="The book">');
    expect(html).toContain('alt="Cover of The Farmer from Merna by Karl Schriftgiesser"');
    expect(html).toContain("Finished 8 December 2026");
    expect(html).toContain('href="/books/the-farmer-from-merna"');
    expect(html).not.toContain(LABEL_HTML);
  });

  it("gives the Chip War design a rating and finish date once the book is finished", () => {
    const done: PublicSite = {
      ...FIXTURE,
      reading_now: FIXTURE.reading_now.filter((b) => b.slug !== "chip-war"),
      finished: [{ ...chipWar, status: "finished", finished_on: "2026-12-20", finished_year: 2026, rating: 8.5, review_placeholder: false, key_ideas: ["An idea from the payload"] }, ...FIXTURE.finished],
    };
    const html = render("/books/chip-war/review", done);
    expect(html).toContain('data-design="chip-war"');
    expect(html).toContain("Rated 8.5 out of 10");
    expect(html).toContain("Finished 20 December 2026");
    expect(html).toContain("An idea from the payload");
    expect(html).not.toContain("Reading now");
  });

  it("does not render a review page for a book with no published review", () => {
    for (const path of ["/books/zero-to-one/review", "/books/the-coming-wave/review"]) {
      const html = render(path);
      expect(html).not.toContain("dxa-post");
      expect(html).not.toContain("data-design");
      expect(html).not.toContain("dxa-essay");
      expect(html).not.toContain(LABEL_HTML);
    }
    // A design in the registry does not conjure a review either.
    const unpublished = withBook((b) => (b.slug === "chip-war" ? { ...b, review: null, review_headline: null, review_placeholder: false } : b));
    const html = render("/books/chip-war/review", unpublished);
    expect(html).not.toContain("data-design");
    expect(html).not.toContain("cw-hero");
    expect(render("/books/nope/review")).toContain("That book isn&#x27;t on the shelf.");
  });
});

describe("links into the review page", () => {
  it("teases the review on a reading book's page, with the placeholder label, and links to it", () => {
    const html = render("/books/chip-war");
    const at = html.indexOf('<section class="dxa-entry dxa-entry--soon"');
    expect(at).toBeGreaterThan(-1);
    const teaser = html.slice(at, html.indexOf("</section>", at));
    expect(teaser).toContain(chipWar.review_headline as string);
    // The label sits with the headline it qualifies.
    expect(teaser).toContain(LABEL_HTML);
    expect(teaser).toContain(`href="${reviewPath("chip-war")}"`);
    expect(html.match(new RegExp(`href="${reviewPath("chip-war")}"`, "g"))).toHaveLength(1);
    expect(html).toContain(`href="${reviewPath("chip-war")}"`);
    // A placeholder has a page but nothing to read: a quiet link, never "Read the review".
    expect(html).toContain("See the review page");
    expect(html).not.toContain("Read the review");
    // The teaser is not the review: the placeholder body stays on the review page.
    expect(html).not.toContain("This is placeholder text, not a review.");
    expect(html).not.toContain("Still being read. No review has been published.");
    expect(html).not.toContain("out of 10");
  });

  it("links a finished, reviewed book's page to its review page", () => {
    const html = render("/books/the-farmer-from-merna");
    expect(html).toContain('href="/books/the-farmer-from-merna/review"');
    expect(html).toContain("Read the review");
  });

  it("offers no review link where there is no review", () => {
    // The menu always links to /reviews; what must be missing is a link to this book's review page.
    expect(render("/books/zero-to-one")).not.toContain("/books/zero-to-one/review");
    expect(render("/books/the-coming-wave")).not.toContain("/books/the-coming-wave/review");
  });

  it("links the home page's lead and cards, and the shelf's tiles, to review pages", () => {
    const home = render("/");
    const at = home.indexOf('class="dx-lead"');
    expect(at).toBeGreaterThan(-1);
    const lead = home.slice(at, home.indexOf("</article>", at));
    // The lead is his best-rated book of the year; the fixture's has a review.
    expect(lead).toContain('href="/books/thinking-fast-and-slow/review"');
    expect(lead).toContain("Read the review");
    const reviewed = FIXTURE.finished.filter(hasReview);
    expect(reviewed.length).toBeGreaterThan(1);
    const shelf = render("/books");
    for (const b of reviewed) {
      expect(home).toContain(`href="${reviewPath(b.slug)}"`);
      // On the shelf, from the book's own tile.
      const tile = shelf.indexOf(`href="/books/${b.slug}"`);
      expect(tile, b.slug).toBeGreaterThan(-1);
      expect(shelf.slice(tile, shelf.indexOf("</li>", tile))).toContain(`href="${reviewPath(b.slug)}"`);
    }
    const unreviewed = FIXTURE.finished.find((b) => !hasReview(b)) as PublicBook;
    expect(home).not.toContain(`href="${reviewPath(unreviewed.slug)}"`);
    expect(shelf).not.toContain(`href="${reviewPath(unreviewed.slug)}"`);
  });
});

describe("the home page's lead story", () => {
  // With nothing rated, the lead falls back to reviews: a written one before a placeholder.
  const unrated: PublicSite = { ...FIXTURE, finished: FIXTURE.finished.map((b) => ({ ...b, rating: null })) };
  const onlyPlaceholder: PublicSite = { ...unrated, finished: unrated.finished.map((b) => ({ ...b, review: null, review_headline: null })) };

  it("leads with the best-rated book of the year, never a placeholder review", () => {
    expect(pickLead(FIXTURE, Date.parse("2026-12-11T12:00:00Z"))).toMatchObject({ reason: "best", year: 2026, book: { slug: "thinking-fast-and-slow" } });
  });

  it("without ratings, prefers a written review to a placeholder, and a placeholder to no review at all", () => {
    expect(pickLead(unrated)?.book.slug).toBe("the-farmer-from-merna");
    expect(pickLead(onlyPlaceholder)).toMatchObject({ reason: "reviewed", book: { slug: "chip-war" } });
    const written: PublicSite = { ...unrated, reading_now: unrated.reading_now.map((b) => (b.slug === "chip-war" ? { ...b, review_placeholder: false, review_published_at: "2026-12-30T00:00:00Z" } : b)) };
    expect(pickLead(written)?.book.slug).toBe("chip-war");
  });

  it("bills a placeholder lead as a review to come, with one quiet link and none of its stand-in text", () => {
    const lead = (html: string) => {
      const at = html.indexOf('class="dx-lead"');
      expect(at).toBeGreaterThan(-1);
      return html.slice(at, html.indexOf("</article>", at));
    };
    // A written review's lead is billed and offered as his review.
    const plain = lead(render("/", unrated));
    expect(plain).toContain("The Farmer from Merna");
    expect(plain).toMatch(/>(Latest|New) review</);
    expect(plain).toContain("Read the review");
    const html = lead(render("/", onlyPlaceholder));
    expect(html).toContain("Chip War");
    expect(html).toContain("Reading now · review to come");
    expect(html).not.toMatch(/(Latest|New) review/);
    expect(html).toContain('href="/books/chip-war/review"');
    expect(html).toContain("See the review page");
    expect(html).not.toContain("Read the review");
    expect(html).not.toContain(chipWar.review_headline as string);
    expect(html).not.toContain("This is placeholder text, not a review.");
    expect(html).not.toContain("out of 10");
    // Finished but unrated, a placeholder lead is still only a review to come.
    const finished: PublicSite = { ...onlyPlaceholder, reading_now: onlyPlaceholder.reading_now.filter((b) => b.slug !== "chip-war"), finished: [{ ...chipWar, status: "finished", finished_on: "2026-12-11", finished_year: 2026 }, ...onlyPlaceholder.finished] };
    const done = lead(render("/", finished));
    expect(done).toContain(">Review to come<");
    expect(done).not.toContain("Read the review");
  });
});

describe("placeholder reviews are not presented as reviews", () => {
  // Chip War finished, rated and newest, but its review is still the labelled placeholder: the live case.
  const finishedPlaceholder: PublicSite = {
    ...FIXTURE,
    reading_now: FIXTURE.reading_now.filter((b) => b.slug !== "chip-war"),
    finished: [{ ...chipWar, status: "finished", finished_on: "2026-12-11", finished_year: 2026, rating: 8.5, review_published_at: "2026-12-31T00:00:00Z", news_at: "2026-12-11T12:00:00Z" }, ...FIXTURE.finished],
  };
  const onlyPlaceholder: PublicSite = {
    ...finishedPlaceholder,
    finished: finishedPlaceholder.finished.map((b) => (b.slug === "chip-war" ? b : { ...b, review: null, review_headline: null, key_ideas: [] })),
  };
  const band = (html: string) => {
    const at = html.indexOf('aria-labelledby="dx-letters"');
    return at < 0 ? "" : html.slice(at, html.indexOf("</section>", at));
  };

  it("spotlights the newest written review on the home page, even when a placeholder is newer", () => {
    const newest = writtenReviews(finishedPlaceholder)[0];
    expect(newest.slug).not.toBe("chip-war");
    const spot = band(render("/", finishedPlaceholder));
    expect(spot).toContain(newest.title);
    expect(spot).not.toContain("Chip War");
    expect(spot).not.toContain(LABEL_HTML);
  });

  it("leaves the review spotlight out when no written review exists", () => {
    const html = render("/", onlyPlaceholder);
    expect(band(html)).toBe("");
    expect(html).not.toContain('id="dx-letters"');
    expect(html).not.toMatch(/The latest review|Latest reviews|A review worth your time/);
    // Chip War is still on the page, as a rated book that opens its own page, not its review.
    expect(html).toContain('href="/books/chip-war"');
    expect(html).not.toContain(`href="${reviewPath("chip-war")}"`);
  });

  it("gives a finished book's placeholder one quiet way to its review page, and no review button", () => {
    const html = render("/books/chip-war", finishedPlaceholder);
    expect(html).toContain(LABEL_HTML);
    expect(html).not.toContain("Read the review");
    expect(html).toContain("dxa-entry--soon");
    expect(html.match(new RegExp(`href="${reviewPath("chip-war")}"`, "g"))).toHaveLength(1);
    expect(html).toContain("See the review page");
    // No "Reviewed" mark for a review that is not his yet.
    expect(html).not.toContain(">Reviewed<");
  });

  it("lists placeholders after his reviews on the Reviews page, under their own heading", () => {
    const html = render("/reviews", finishedPlaceholder);
    const soon = html.indexOf("A review on the way");
    expect(soon).toBeGreaterThan(-1);
    for (const b of writtenReviews(finishedPlaceholder)) expect(html.indexOf(`href="${reviewPath(b.slug)}"`)).toBeLessThan(soon);
    expect(html.indexOf(`href="${reviewPath("chip-war")}"`)).toBeGreaterThan(soon);
    // Stamped as not yet written, with none of its stand-in words.
    const draft = html.slice(html.indexOf(`href="${reviewPath("chip-war")}"`));
    expect(draft.slice(0, draft.indexOf("</li>"))).toContain("Not yet written");
    expect(html).not.toContain(chipWar.review_headline as string);
    expect(html).not.toContain("This is placeholder text, not a review.");
    const none = render("/reviews", onlyPlaceholder);
    expect(none).toContain("The first review is still on the desk.");
    expect(none).toContain("A review on the way");
    expect(none).toContain("Not yet written");
    expect(none).not.toContain(chipWar.review_headline as string);
    expect(none).not.toContain("This is placeholder text, not a review.");
  });

  it("keeps placeholders out of the shelf's review links and its Reviewed only filter", () => {
    const shelf = render("/books", finishedPlaceholder);
    expect(shelf).not.toContain(`href="${reviewPath("chip-war")}"`);
    expect(render("/books?reviewed=1", finishedPlaceholder)).not.toContain('href="/books/chip-war"');
    // With no written review at all, the filter is not offered.
    expect(render("/books", onlyPlaceholder)).not.toContain("Reviewed only");
  });
});
