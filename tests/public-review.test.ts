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

/** What a Review coming page says while the book is still being read. */
const COMING_READING = "Nithin is reading Chip War now. His review will appear here once he has written it.";
/** Chip War with a review of his own, published: Review coming off. */
const REAL = { review_placeholder: false, review_headline: "His headline", review: "His own words.", review_published_at: "2026-12-20T00:00:00Z" };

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
  it("is a book still being read, with Review coming on, no review text and no rating", () => {
    expect(chipWar).toBeTruthy();
    expect(chipWar.status).toBe("reading");
    expect(chipWar.rating).toBeNull();
    expect(chipWar.key_ideas).toEqual([]);
    expect(hasReview(chipWar)).toBe(true);
    expect(isPlaceholderReview(chipWar)).toBe(true);
    expect(chipWar.review).toBeNull();
    expect(chipWar.review_headline).toBeNull();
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
    // Review coming: no review text, only where things stand.
    expect(html).toContain(COMING_READING);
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
    expect(label).toBeLessThan(html.indexOf(COMING_READING));
    // A note, not a hidden or screen-reader-only aside.
    expect(html).toMatch(/<p class="nn-placeholder[^"]*" role="note">/);
    expect(html).not.toMatch(/class="[^"]*nn-sr[^"]*"[^>]*>[^<]*Placeholder text\./);
  });

  it("does not show the placeholder label once the review is real", () => {
    const real = withBook((b) => (b.slug === "chip-war" ? { ...b, ...REAL } : b));
    const html = render("/books/chip-war/review", real);
    expect(html).toContain('data-design="chip-war"');
    expect(html).not.toContain(LABEL_HTML);
    expect(html).not.toContain("nn-placeholder");
    // Unflagged reviews elsewhere never carry it either.
    expect(render("/books/the-farmer-from-merna/review")).not.toContain(LABEL_HTML);
    expect(render("/books/the-farmer-from-merna")).not.toContain(LABEL_HTML);
  });

  it("opens Focus on its factory, with the cover in the middle and the scene kept out of the way of a screen reader", () => {
    const focus = withBook((b) => (b.slug === "chip-war" ? { ...b, slug: "focus", title: "Focus", subtitle: null, authors: ["Marc Hijink"] } : b));
    const html = render("/books/focus/review", focus);
    expect(html).toContain('data-design="focus"');
    expect(html).not.toContain('data-design="generic"');
    expect(html).toMatch(/<h1[^>]*>Focus<\/h1>/);
    expect(html).toContain('alt="Cover of Focus by Marc Hijink"');
    expect(html).toMatch(/<div class="fo-scene__picture" aria-hidden="true">/);
    // The still is in the page from the start; the film only joins it in a browser that wants motion.
    expect(html).toContain("fo-scene__still");
    expect(html).not.toContain("<video");
    // The review itself is untouched.
    expect(html).toContain(LABEL_HTML);
    expect(html).toContain('href="/books/focus"');
  });

  it("gives a book without a bespoke design the generic page", () => {
    const html = render("/books/the-farmer-from-merna/review");
    expect(html).toContain('data-design="generic"');
    expect(html).toContain("nn-greview");
    expect(html).not.toContain("cw-hero");
    expect(html).toMatch(/<h1[^>]*>The Farmer from Merna<\/h1>/);
    expect(html).toContain("Placeholder headline: how a farmer built an insurer");
    expect(html).toContain("Placeholder review text for design work only.");
    expect(html).toContain("Key ideas");
    expect(html).toContain("Placeholder idea two");
    expect(html).toContain("min read");
    // Finished and rated: the rating shows here.
    expect(html).toContain("Rated 9 out of 10");
    expect(html).toContain("--tone-h");
    expect(html).toContain('href="/books/the-farmer-from-merna"');
  });

  it("gives the Chip War design a rating and finish date once the book is finished", () => {
    const done: PublicSite = {
      ...FIXTURE,
      reading_now: FIXTURE.reading_now.filter((b) => b.slug !== "chip-war"),
      finished: [{ ...chipWar, status: "finished", finished_on: "2026-12-20", finished_year: 2026, rating: 8.5, ...REAL, key_ideas: ["An idea from the payload"] }, ...FIXTURE.finished],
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
      expect(html).not.toContain("nn-review");
      expect(html).not.toContain("data-design");
      expect(html).not.toContain("nn-essay");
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
    expect(html).toContain("nn-teaser");
    expect(html).toContain(LABEL_HTML);
    expect(html).toContain(`href="${reviewPath("chip-war")}"`);
    // A placeholder has a page but nothing to read: a quiet link, never "Read the review".
    expect(html).toContain("See the review page");
    expect(html).not.toContain("Read the review");
    // The teaser is not the review: the placeholder body stays on the review page.
    expect(html).not.toContain(COMING_READING);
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

  it("links the home page's papers, and the list's tiles, to review pages", () => {
    const home = render("/");
    const papers = home.slice(home.indexOf('id="nn-reviews"'), home.indexOf("</section>", home.indexOf('id="nn-reviews"')));
    const reviewed = FIXTURE.finished.filter(hasReview);
    expect(reviewed.length).toBeGreaterThan(1);
    expect(papers).toContain("Read the review");
    const shelf = render("/books?view=list");
    for (const b of reviewed) {
      expect(papers).toContain(`href="${reviewPath(b.slug)}"`);
      expect(shelf).toContain(`href="${reviewPath(b.slug)}"`);
    }
    const unreviewed = FIXTURE.finished.find((b) => !hasReview(b)) as PublicBook;
    expect(home).not.toContain(`href="${reviewPath(unreviewed.slug)}"`);
    expect(shelf).not.toContain(`href="${reviewPath(unreviewed.slug)}"`);
  });
});

describe("pressing a book", () => {
  it("opens the review page when the book has one, otherwise the page about the book", () => {
    for (const path of ["/", "/books", "/books?view=list", "/books/zero-to-one"]) {
      const html = render(path);
      for (const b of [...FIXTURE.finished, ...FIXTURE.reading_now].filter(hasReview)) expect(html).not.toContain(`href="/books/${b.slug}"`);
    }
    expect(render("/books")).toContain('href="/books/zero-to-one"');
  });

  it("keeps the page about the book one press from the review", () => {
    const html = render("/books/thinking-fast-and-slow/review");
    const crumb = html.slice(html.indexOf("nn-rcrumb"), html.indexOf("</p>", html.indexOf("nn-rcrumb")));
    expect(crumb).toContain("The shelf");
    expect(crumb).toContain('href="/books/thinking-fast-and-slow"');
    expect(crumb).toContain("About the book");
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
    const written: PublicSite = { ...unrated, reading_now: unrated.reading_now.map((b) => (b.slug === "chip-war" ? { ...b, ...REAL, review_published_at: "2026-12-30T00:00:00Z" } : b)) };
    expect(pickLead(written)?.book.slug).toBe("chip-war");
  });

  it("always deals the lead onto the opening table, without a score when it has none", () => {
    const html = render("/", onlyPlaceholder);
    const lead = html.slice(html.indexOf('class="ft-deal'), html.indexOf("</section>"));
    expect(lead).toContain('href="/books/chip-war/review"');
    expect(lead).not.toContain("out of 10");
    expect(html).not.toContain("cw-lead");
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
    const at = html.indexOf('id="nn-reviews"');
    return at < 0 ? "" : html.slice(at, html.indexOf("</section>", at));
  };

  it("spotlights the newest written review on the home page, even when a placeholder is newer", () => {
    const newest = writtenReviews(finishedPlaceholder)[0];
    expect(newest.slug).not.toBe("chip-war");
    const spot = band(render("/", finishedPlaceholder));
    expect(spot).toContain(newest.title);
    expect(spot).toContain("Recent reviews");
    // The coming review may follow, but only after the written ones and only under its label.
    const coming = spot.indexOf("Chip War");
    expect(coming).toBeGreaterThan(spot.indexOf(newest.title));
    expect(spot.indexOf("Read the review")).toBeLessThan(coming);
    expect(spot.slice(coming, spot.indexOf("</a>", coming))).toContain(LABEL_HTML);
    expect(spot.slice(coming, spot.indexOf("</a>", coming))).not.toContain("Read the review");
  });

  it("never claims to have a review when none is written", () => {
    const html = render("/", onlyPlaceholder);
    const spot = band(html);
    expect(html).not.toMatch(/The latest review|Latest reviews|Recent reviews/);
    expect(spot).toContain("Reviews and ratings");
    expect(html).not.toContain("Read the review");
    // The coming review is labelled; every other paper opens its book, with a score and no promise.
    expect(spot).toContain(LABEL_HTML);
    expect(spot.match(new RegExp(LABEL_HTML, "g"))).toHaveLength(1);
    expect(spot.match(/class="ft-lines"/g)).toHaveLength(1);
    expect(spot.match(/href="\/books\/[^"]+\/review"/g)).toEqual([`href="${reviewPath("chip-war")}"`]);
  });

  it("gives a finished book's placeholder one quiet way to its review page, and no review button", () => {
    const html = render("/books/chip-war", finishedPlaceholder);
    expect(html).toContain(LABEL_HTML);
    expect(html).not.toContain("Read the review");
    expect(html).not.toContain("nn-bookhero__review");
    expect(html.match(new RegExp(`href="${reviewPath("chip-war")}"`, "g"))).toHaveLength(1);
    expect(html).toContain("See the review page");
    // No "Review" flag for a review that is not his yet.
    expect(html).not.toContain("nn-flag--reviewed");
  });

  it("lists placeholders after his reviews on the Reviews page, under their own heading", () => {
    const html = render("/reviews", finishedPlaceholder);
    const soon = html.indexOf("A review on the way");
    expect(soon).toBeGreaterThan(-1);
    for (const b of writtenReviews(finishedPlaceholder)) expect(html.indexOf(`href="${reviewPath(b.slug)}"`)).toBeLessThan(soon);
    expect(html.indexOf(`href="${reviewPath("chip-war")}"`)).toBeGreaterThan(soon);
    const none = render("/reviews", onlyPlaceholder);
    expect(none).toContain("The first review is on its way.");
    expect(none).toContain("A review on the way");
    expect(none).toContain(LABEL_HTML);
  });

  it("opens a book whose review is coming on its review page, but keeps it out of the Reviewed only filter", () => {
    expect(render("/books", finishedPlaceholder)).toContain(`href="${reviewPath("chip-war")}"`);
    expect(render("/books?view=list", finishedPlaceholder)).not.toContain('aria-label="Read the review of Chip War"');
    expect(render("/books?reviewed=1", finishedPlaceholder)).not.toContain('href="/books/chip-war');
    // With no written review at all, the filter is not offered.
    expect(render("/books", onlyPlaceholder)).not.toContain("Reviewed only");
  });
});
