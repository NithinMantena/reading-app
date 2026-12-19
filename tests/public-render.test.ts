// Smoke test: every public route renders to HTML from the fixture without throwing, shows what
// the contract provides and nothing invented.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import PublicApp from "../src/public/PublicApp";
import { FIXTURE } from "../src/public/fixture";
import { hasWrittenReview, pickLead, reviewPath, writtenReviews } from "../src/public/lib/books";
import type { PublicSite } from "../src/public/types";

function render(path: string, site: PublicSite | null = FIXTURE): string {
  // React warns that layout effects do nothing on the server; that is expected here.
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    // React separates adjacent text nodes with comment markers; drop them so text reads plainly.
    return renderToString(createElement(MemoryRouter, { initialEntries: [path] }, createElement(PublicApp, { initialSite: site }))).replace(/<!-- -->/g, "");
  } finally {
    spy.mockRestore();
  }
}

describe("public site pages", () => {
  it("renders the home page with every section", () => {
    const html = render("/");
    for (const heading of ["On the nightstand", "Latest reviews", "The stack", "Favourites", "Recently finished", "From the journal", "By the numbers", "Ask the library"]) {
      expect(html, heading).toMatch(new RegExp(`<h2[^>]*>${heading}</h2>`));
    }
    expect(html).toContain('href="/reviews"');
    expect(html).toContain("The best book of");
    expect(html).toContain("The Farmer from Merna");
    expect(html).toContain('href="/desk"');
  });

  it("puts the reading queue high on the home page and in the main nav", () => {
    const html = render("/");
    // In the header nav, and as a block that comes before the favourites and the recent finishes.
    expect(html).toMatch(/<header class="dx-mast">.*?<nav class="dx-nav" aria-label="Main">.*?href="\/up-next".*?<\/nav>/s);
    const next = html.indexOf('aria-labelledby="dx-stack"');
    expect(next).toBeGreaterThan(-1);
    expect(next).toBeLessThan(html.indexOf('aria-labelledby="dx-favs"'));
    expect(next).toBeLessThan(html.indexOf('aria-labelledby="dx-ledger"'));
    // The queue is not inside a scroll reveal: it can never be left hidden.
    const strip = html.slice(next, html.indexOf("</section>", next));
    expect(strip).not.toMatch(/reveal|hidden=""|inert/i);
    // Every book in the queue, in order.
    let at = -1;
    for (const b of FIXTURE.up_next) {
      const i = strip.indexOf(`href="/up-next/${b.slug}"`);
      expect(i).toBeGreaterThan(at);
      at = i;
    }
  });

  it("leads with his best-rated book of the year and keeps unreviewed books quiet", () => {
    const html = render("/");
    expect(pickLead(FIXTURE)?.book.slug).toBe("thinking-fast-and-slow");
    const at = html.indexOf('class="dx-lead"');
    expect(at).toBeGreaterThan(-1);
    const lead = html.slice(at, html.indexOf("</article>", at));
    expect(lead).toContain("Thinking, Fast and Slow");
    expect(lead).toContain("The best book of 2026");
    // A book with no review, favourite mark or high rating is a row in the ledger, not a card.
    const ledger = html.indexOf('aria-labelledby="dx-ledger"');
    expect(ledger).toBeGreaterThan(at);
    expect(html.slice(html.indexOf('class="dx-front'), ledger)).not.toContain("Zero to One");
    expect(html.slice(ledger, html.indexOf("</section>", ledger))).toContain("Zero to One");
  });

  it("lists the whole reading queue, in order, at /up-next", () => {
    const html = render("/up-next");
    expect(FIXTURE.up_next.length).toBeGreaterThan(1);
    let at = -1;
    for (const b of FIXTURE.up_next) {
      const i = html.indexOf(`href="/up-next/${b.slug}"`);
      expect(i).toBeGreaterThan(at);
      at = i;
    }
    expect(html).toContain("Next in line");
    expect(html).toContain('aria-current="page"');
    const ten: PublicSite = { ...FIXTURE, up_next: Array.from({ length: 10 }, (_, i) => ({ ...FIXTURE.up_next[0], slug: `queued-${i + 1}`, title: `Queued ${i + 1}`, rank: i + 1 })) };
    const full = render("/up-next", ten);
    expect(full).toContain("The next 10 books");
    expect(full.match(/class="dx-five__item/g)).toHaveLength(10);
    expect(render("/up-next", { ...FIXTURE, up_next: [] })).toContain("Nothing is queued up right now");
  });

  it("hides every Ask entry point when AI is off", () => {
    const html = render("/", { ...FIXTURE, ai_enabled: false });
    expect(render("/")).toContain("Ask the library");
    expect(html).not.toContain("Ask the library");
    expect(html).not.toContain('href="/ask"');
    expect(render("/ask", { ...FIXTURE, ai_enabled: false })).toContain("Questions are closed for now");
  });

  it("renders the shelf grouped by year", () => {
    const html = render("/books");
    expect(html).toContain(">2026<");
    expect(html).toContain(">2025<");
    expect(html).toContain("Reviewed only");
    expect(html.indexOf(">2026<")).toBeLessThan(html.indexOf(">2025<"));
  });

  it("applies shelf filters from the address", () => {
    const html = render("/books?topic=Psychology");
    expect(html).toContain("Noise");
    expect(html).not.toContain("Zero to One");
  });

  it("renders a reviewed book with its rating, review and key ideas", () => {
    const html = render("/books/the-farmer-from-merna");
    expect(html).toContain("Rated 9 out of 10");
    expect(html).toContain("Placeholder headline");
    expect(html).toContain("Key ideas");
    expect(html).toContain("From the journal");
  });

  it("sets a review as an essay with its key ideas alongside", () => {
    // The book's page opens the review with its reading time; the essay is on the review page.
    const book = render("/books/the-farmer-from-merna");
    expect(book).toContain("min read");
    expect(book).toContain('href="/books/the-farmer-from-merna/review"');
    expect(book).not.toContain("No review of this book has been published");
    const html = render("/books/the-farmer-from-merna/review");
    const at = html.indexOf('<div class="dxa-essay">');
    expect(at).toBeGreaterThan(-1);
    const essay = html.slice(at, html.indexOf("</div>", at));
    expect(essay.match(/<p[ >]/g)).toHaveLength(2);
    expect(essay).toContain("Placeholder review text for design work only.");
    expect(html).toContain("min read");
    // The key ideas follow the essay as numbered notes.
    const ideas = html.indexOf('class="dxa-ideas');
    expect(ideas).toBeGreaterThan(at);
    const farmer = FIXTURE.finished.find((b) => b.slug === "the-farmer-from-merna");
    expect(farmer?.key_ideas.length).toBeGreaterThan(1);
    for (const idea of farmer?.key_ideas ?? []) expect(html.slice(ideas)).toContain(`<span class="dxa-ideas__text">${idea}</span>`);
  });

  it("never invents a review, and keeps the summary apart from his view", () => {
    const html = render("/books/zero-to-one");
    expect(html).not.toContain("dxa-entry");
    expect(html).not.toContain("No review yet");
    expect(html).not.toContain("Key ideas");
    expect(html).toContain("No review of this book has been published.");
    const described: PublicSite = { ...FIXTURE, finished: FIXTURE.finished.map((b) => (b.slug === "zero-to-one" ? { ...b, description: "A plain summary sentence." } : b)) };
    const about = render("/books/zero-to-one", described);
    expect(about).toContain("About the book");
    expect(about).toContain("A plain summary sentence.");
    expect(about).toContain("not a review");
    expect(render("/books/the-coming-wave")).toContain("Still being read");
  });

  it("renders up-next, journal, ask and not-found pages", () => {
    expect(render("/up-next/steve-jobs")).toContain("Not read yet.");
    expect(render("/journal")).toContain("Placeholder journal entry");
    expect(render("/journal/placeholder-journal-entry")).toContain("Journal entries are written by Nithin in the desk.");
    expect(render("/ask")).toContain("What would you like to know?");
    expect(render("/nowhere")).toContain("This page was never printed.");
    expect(render("/books/nope")).toContain("That book isn&#x27;t on the shelf.");
    expect(render("/journal/nope")).toContain("That note was never filed.");
  });

  it("shows a skeleton, not a spinner, before the payload arrives", () => {
    const html = render("/", null);
    expect(html).toContain("nn-skeleton");
    expect(html).toContain("Opening the library");
  });

  it("keeps an empty library warm and honest", () => {
    const empty: PublicSite = { ...FIXTURE, reading_now: [], finished: [], up_next: [], journal: [], topics: [], stats: { finished_count: 0, finished_this_year: 0, average_rating: null, reviews_count: 0, first_year: null } };
    const home = render("/", empty);
    expect(home).toContain("The shelves are still being set up");
    // Nothing invented to fill the space: no lead, no lists, no numbers.
    expect(home).not.toContain('class="dx-lead"');
    expect(home).not.toMatch(/href="\/(books|up-next|journal)\/[^"]/);
    expect(home).not.toMatch(/<dd>/);
    expect(render("/books", empty)).toContain("Nothing finished yet");
    expect(render("/journal", empty)).toContain("Nothing in the notebook yet.");
    expect(render("/up-next", empty)).toContain("Nothing is queued up right now");
  });

  it("marks the books that stand out on the shelf and keeps the rest quiet, with topic, year, score, search and review filters", () => {
    const html = render("/books");
    const tile = (slug: string) => {
      const at = html.indexOf(`href="/books/${slug}"`);
      expect(at, slug).toBeGreaterThan(-1);
      return html.slice(at, html.indexOf("</li>", at));
    };
    // A reviewed, rated book carries its score and a Reviewed mark; a book with neither carries nothing.
    expect(tile("the-farmer-from-merna")).toContain("Rated 9 out of 10");
    expect(tile("the-farmer-from-merna")).toContain('class="dx-lib__tag">Reviewed<');
    expect(tile("zero-to-one")).toContain("Rated 7.5 out of 10");
    expect(tile("zero-to-one")).not.toContain("Reviewed");
    expect(tile("in-the-plex")).not.toContain("dx-lib__marks");
    // The filters, each with a visible label.
    expect(html).toContain('role="search"');
    for (const [id, label] of [["dx-lib-q", "Search"], ["dx-lib-year", "Year"], ["dx-lib-topic", "Topic"], ["dx-lib-score", "Score"]]) {
      expect(html).toContain(`<label class="dx-lib__label" for="${id}">${label}</label>`);
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain("Reviewed only");
    const y2025 = render("/books?year=2025");
    expect(y2025).not.toContain('id="dx-lib-2026"');
    expect(y2025).toContain('id="dx-lib-2025"');
    const found = render("/books?q=thiel");
    expect(found).toContain("Zero to One");
    expect(found).not.toContain("The Farmer from Merna");
    expect(found).toContain("1 of 9 books");
    const topScores = render("/books?rating=9");
    for (const b of FIXTURE.finished) expect(topScores.includes(`href="/books/${b.slug}"`), b.slug).toBe(b.rating !== null && b.rating >= 9);
    const reviewed = render("/books?reviewed=1");
    for (const b of FIXTURE.finished) expect(reviewed.includes(`href="/books/${b.slug}"`), b.slug).toBe(hasWrittenReview(b));
    expect(render("/books?q=no-such-book")).toContain("Nothing on the shelf matches that.");
  });
});

describe("owner links", () => {
  afterEach(() => vi.unstubAllGlobals());
  const pages = ["/", "/books", "/books/the-farmer-from-merna", "/books/the-farmer-from-merna/review", "/up-next", "/up-next/steve-jobs", "/journal/placeholder-journal-entry"];

  it("are never shown to a visitor with no desk session", () => {
    for (const path of pages) {
      const html = render(path);
      expect(html).not.toContain("nn-owner");
      expect(html).not.toContain("desk/find");
      expect(html).not.toContain("Edit in desk");
    }
    // Other keys in storage do not count, and blocked storage reads as a visitor.
    vi.stubGlobal("localStorage", { length: 1, key: () => "nn.lastVisit", getItem: () => null });
    expect(render("/books/the-farmer-from-merna")).not.toContain("nn-owner");
    vi.stubGlobal("localStorage", {
      get length(): number {
        throw new Error("SecurityError");
      },
      key: () => null,
    });
    expect(render("/books/the-farmer-from-merna")).not.toContain("nn-owner");
  });

  it("point at the matching desk page when the owner is signed in", () => {
    vi.stubGlobal("localStorage", { length: 1, key: () => "sb-projectref-auth-token", getItem: () => null });
    expect(render("/books/the-farmer-from-merna")).toContain('href="/desk/find/books/the-farmer-from-merna"');
    expect(render("/books/the-farmer-from-merna/review")).toContain('href="/desk/find/books/the-farmer-from-merna"');
    expect(render("/up-next/steve-jobs")).toContain('href="/desk/find/up-next/steve-jobs"');
    expect(render("/journal/placeholder-journal-entry")).toContain('href="/desk/find/journal/placeholder-journal-entry"');
    expect(render("/")).toContain('href="/desk/public"');
  });
});

describe("reviews are easy to find", () => {
  it("lists every published review on /reviews, the placeholder stamped as not yet written", () => {
    const html = render("/reviews");
    expect(html).toContain('<h1 class="dx-ix-head__title">Reviews</h1>');
    for (const b of writtenReviews(FIXTURE)) expect(html).toContain(`href="${reviewPath(b.slug)}"`);
    expect(html).toContain('href="/books/chip-war/review"');
    // The placeholder is listed as a page still to be written, stamped so, and none of its
    // stand-in words are shown as if they were his.
    const at = html.indexOf('href="/books/chip-war/review"');
    expect(html.slice(at, html.indexOf("</li>", at))).toContain("Not yet written");
    const chipWar = FIXTURE.reading_now.find((b) => b.slug === "chip-war");
    expect(chipWar?.review_placeholder).toBe(true);
    expect(html).not.toContain(chipWar?.review_headline as string);
    expect(html).not.toContain("This is placeholder text, not a review.");
  });

  it("puts Reviews first in the main menu and leads the home page with reviews and favourites, no signposts", () => {
    // Earlier years supply a full row of all-time favourites.
    const older = ["Lying", "The Selfish Gene", "The Most Important Thing", "How to Win Friends and Influence People"].map((title, i) => ({ ...FIXTURE.finished[0], slug: title.toLowerCase().replace(/ /g, "-"), title, rating: 9.4 - i / 10, favorite: true, finished_year: 2019 + i, finished_on: null, review: null, review_headline: null }));
    const site: PublicSite = { ...FIXTURE, finished: [...FIXTURE.finished.map((b) => (b.title === "Noise" ? { ...b, rating: 9.5 } : b)), ...older] };
    const html = render("/", site);
    expect(html).toMatch(/<nav class="dx-nav" aria-label="Main"><a class="dx-nav__link[^"]*" href="\/reviews">Reviews<\/a>/);
    expect(html).not.toContain('class="nn-guide"');
    expect(html).not.toContain("How the ratings work");
    // The lead, then his reviews, then the favourites, then the quiet ledger of recent finishes.
    const lead = html.indexOf('class="dx-lead"');
    const reviews = html.indexOf('aria-labelledby="dx-letters"');
    const favs = html.indexOf('aria-labelledby="dx-favs"');
    const ledger = html.indexOf('aria-labelledby="dx-ledger"');
    expect(lead).toBeGreaterThan(0);
    expect(reviews).toBeGreaterThan(lead);
    expect(favs).toBeGreaterThan(reviews);
    expect(ledger).toBeGreaterThan(favs);
    // The favourites: this year's best, then the all-time shelf, which the earlier years fill.
    const favourites = html.slice(favs, ledger);
    const year = favourites.indexOf(">The best of 2026</h3>");
    const allTime = favourites.indexOf(">All time</h3>");
    expect(year).toBeGreaterThan(-1);
    expect(allTime).toBeGreaterThan(year);
    const yearWall = favourites.slice(year, allTime);
    const allWall = favourites.slice(allTime);
    for (const b of older) {
      expect(allWall).toContain(`href="/books/${b.slug}"`);
      expect(yearWall).not.toContain(`href="/books/${b.slug}"`);
    }
    // Highest rated first, each with its score; the lead is not repeated.
    expect(allWall.indexOf('href="/books/noise"')).toBeLessThan(allWall.indexOf('href="/books/lying"'));
    expect(allWall.match(/class="dx-wall__item"/g)?.length).toBe(allWall.match(/Rated [\d.]+ out of 10/g)?.length);
    expect(favourites).not.toContain("thinking-fast-and-slow");
    // The covers are decoration beside the titles, hidden from assistive tech.
    expect(favourites).toContain("<img");
    expect(favourites).not.toMatch(/<img[^>]*alt="[^"]+"/);
  });

  it("highlights Reviews, not Books, on a review page", () => {
    for (const path of ["/books/chip-war/review", "/books/the-farmer-from-merna/review"]) {
      const html = render(path);
      expect(html).toContain('<a class="dx-nav__link is-on" aria-current="page" href="/reviews">Reviews</a>');
      expect(html).toContain('<a class="dx-nav__link" href="/books">Library</a>');
      expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    }
    // The book's own page is in the library.
    expect(render("/books/chip-war")).toContain('<a class="dx-nav__link is-on" aria-current="page" href="/books">Library</a>');
  });
  it("links the journal in the footer only when the header does", () => {
    const footer = (html: string) => {
      const at = html.indexOf('<footer class="dx-foot"');
      expect(at).toBeGreaterThan(-1);
      return html.slice(at);
    };
    // The front page's masthead, or the slim bar inside.
    const header = (html: string) => {
      const at = html.search(/<header class="dx-(mast|bar)"/);
      expect(at).toBeGreaterThan(-1);
      return html.slice(at, html.indexOf("</header>", at));
    };
    const withNotes = render("/");
    expect(header(withNotes)).toContain('href="/journal"');
    expect(footer(withNotes)).toContain('href="/journal"');
    const noNotes = render("/", { ...FIXTURE, journal: [] });
    expect(header(noNotes)).not.toContain('href="/journal"');
    expect(footer(noNotes)).not.toContain('href="/journal"');
    // The journal page itself still shows where you are.
    expect(header(render("/journal", { ...FIXTURE, journal: [] }))).toContain('href="/journal"');
  });

  it("sets the shelf in numbers as an even set of four from the payload", () => {
    const numbers = (html: string) => {
      const at = html.indexOf('aria-labelledby="dx-numbers"');
      expect(at).toBeGreaterThan(-1);
      return html.slice(at, html.indexOf("</dl>", at));
    };
    // As the live payload is today: no average (ratings under 8 are private) and no written review.
    const row = numbers(render("/", { ...FIXTURE, stats: { ...FIXTURE.stats, average_rating: null, reviews_count: 0 } }));
    expect(row).toContain('class="dx-numbers__list"');
    expect(row.match(/<dt>/g)).toHaveLength(4);
    expect(row).toContain("<dt>books finished since 2023</dt><dd>34</dd>");
    expect(row).toContain("<dt>finished this year</dt><dd>9</dd>");
    expect(row).toContain(`<dt>books in progress</dt><dd>${FIXTURE.reading_now.length}</dd>`);
    expect(row).not.toContain("average rating");
    expect(row).not.toContain("reviews written");
    // When the payload publishes an average and reviews, they are shown as sent.
    const full = numbers(render("/"));
    expect(full.match(/<dt>/g)).toHaveLength(4);
    expect(full).toContain("<dt>average rating, out of 10</dt><dd>8.6</dd>");
    expect(full).toContain("<dt>reviews written</dt><dd>3</dd>");
  });
});
