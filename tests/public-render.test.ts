// Smoke test: every public route renders to HTML from the fixture without throwing, shows what
// the contract provides and nothing invented.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import PublicApp from "../src/public/PublicApp";
import { FIXTURE } from "../src/public/fixture";
import type { PublicSite } from "../src/public/types";

function render(path: string, site: PublicSite | null = FIXTURE): string {
  // React warns that layout effects do nothing on the server; that is expected here.
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    return renderToString(createElement(MemoryRouter, { initialEntries: [path] }, createElement(PublicApp, { initialSite: site })));
  } finally {
    spy.mockRestore();
  }
}

describe("public site pages", () => {
  it("renders the home page with every section", () => {
    const html = render("/");
    expect(html).toContain("On the nightstand");
    expect(html).toContain("Recently finished");
    expect(html).toMatch(/The latest review|Latest reviews/);
    expect(html).toContain('href="/reviews"');
    expect(html).toContain("My best book of");
    expect(html).toContain("From the journal");
    expect(html).toContain("Ask my library");
    expect(html).toContain("The Farmer from Merna");
    expect(html).toContain('href="/desk"');
  });

  it("puts the reading queue high on the home page and in the main nav", () => {
    const html = render("/");
    // In the header nav, and as a strip that comes before the shelf sections.
    expect(html).toMatch(/<nav class="nn-nav"[^>]*>.*?href="\/up-next".*?<\/nav>/s);
    const next = html.indexOf('id="nn-next"');
    expect(next).toBeGreaterThan(-1);
    expect(next).toBeLessThan(html.indexOf('id="nn-recent"'));
    // The queue is not inside a scroll reveal: it can never be left hidden.
    const strip = html.slice(next, html.indexOf('</section>', next));
    expect(strip).not.toContain("nn-reveal");
    for (const b of FIXTURE.up_next) expect(strip).toContain(`href="/up-next/${b.slug}"`);
  });

  it("leads with his best-rated book of the year and keeps unreviewed books quiet", () => {
    const html = render("/");
    const lead = html.slice(html.indexOf('class="nn-lead'), html.indexOf("</section>", html.indexOf('class="nn-lead')));
    expect(lead).toContain("Thinking, Fast and Slow");
    expect(lead).toContain("My best book of 2026");
    // A book with no review, favourite mark or high rating is a row, not a card.
    const features = html.slice(html.indexOf('id="nn-reviews"'), html.indexOf('id="nn-recent"'));
    expect(features).not.toContain("Zero to One");
    expect(html.slice(html.indexOf('id="nn-recent"'))).toContain("Zero to One");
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
    expect(full).toContain("The next ten");
    expect(full.match(/class="nn-queue__item/g)).toHaveLength(10);
    expect(render("/up-next", { ...FIXTURE, up_next: [] })).toContain("Nothing is queued up right now");
  });

  it("hides every Ask entry point when AI is off", () => {
    const html = render("/", { ...FIXTURE, ai_enabled: false });
    expect(html).not.toContain("Ask my library");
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
    const html = render("/books/the-farmer-from-merna");
    expect(html).toContain("nn-essay");
    expect(html).toContain("min read");
    expect(html).toContain("nn-ideas__quote");
    expect(html).not.toContain("No review of this book has been published");
  });

  it("never invents a review, and keeps the summary apart from his view", () => {
    const html = render("/books/zero-to-one");
    expect(html).not.toContain("nn-essay");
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
    expect(render("/nowhere")).toContain("This page isn&#x27;t on the shelf.");
    expect(render("/books/nope")).toContain("That book isn&#x27;t on the shelf.");
    expect(render("/journal/nope")).toContain("That journal note can&#x27;t be found.");
  });

  it("shows a skeleton, not a spinner, before the payload arrives", () => {
    const html = render("/", null);
    expect(html).toContain("nn-skeleton");
    expect(html).toContain("Opening the library");
  });

  it("keeps an empty library warm and honest", () => {
    const empty: PublicSite = { ...FIXTURE, reading_now: [], finished: [], up_next: [], journal: [], topics: [], stats: { finished_count: 0, finished_this_year: 0, average_rating: null, reviews_count: 0, first_year: null } };
    expect(render("/", empty)).toContain("The shelves are still being set up");
    expect(render("/books", empty)).toContain("Nothing finished yet");
    expect(render("/journal", empty)).toContain("No notes have been published yet");
  });

  it("separates featured books from quiet ones on the shelf, with topic, year and search filters", () => {
    const html = render("/books");
    expect(html).toContain("nn-grid--featured");
    expect(html).toContain("nn-rows");
    expect(html).toContain('aria-label="Year finished"');
    expect(html).toContain('id="nn-shelf-q"');
    const y2025 = render("/books?year=2025");
    expect(y2025).not.toContain(">2026</h2>");
    expect(y2025).toContain(">2025</h2>");
    const found = render("/books?q=thiel");
    expect(found).toContain("Zero to One");
    expect(found).not.toContain("The Farmer from Merna");
  });
});

describe("owner links", () => {
  afterEach(() => vi.unstubAllGlobals());
  const pages = ["/", "/books", "/books/the-farmer-from-merna", "/up-next", "/up-next/steve-jobs", "/journal/placeholder-journal-entry"];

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
    expect(render("/up-next/steve-jobs")).toContain('href="/desk/find/up-next/steve-jobs"');
    expect(render("/journal/placeholder-journal-entry")).toContain('href="/desk/find/journal/placeholder-journal-entry"');
    expect(render("/")).toContain('href="/desk/public"');
  });
});

describe("reviews are easy to find", () => {
  it("lists every published review on /reviews, review coming labeled", () => {
    const html = render("/reviews");
    expect(html).toContain('<h1 class="nn-h1">Reviews</h1>');
    expect(html).toContain('href="/books/chip-war/review"');
    expect(html).toContain("Nithin&#x27;s review is coming.");
  });

  it("puts Reviews first in the main menu and leads the home page with reviews and favourites, no signposts", () => {
    // Earlier years supply a full row of all-time favourites.
    const older = ["Lying", "The Selfish Gene", "The Most Important Thing", "How to Win Friends and Influence People"].map((title, i) => ({ ...FIXTURE.finished[0], slug: title.toLowerCase().replace(/ /g, "-"), title, rating: 9.4 - i / 10, favorite: true, finished_year: 2019 + i, finished_on: null, review: null, review_headline: null }));
    const site: PublicSite = { ...FIXTURE, finished: [...FIXTURE.finished.map((b) => (b.title === "Noise" ? { ...b, rating: 9.5 } : b)), ...older] };
    const html = render("/", site);
    expect(html).toMatch(/<nav class="nn-nav"[^>]*><a class="nn-nav__link[^"]*" href="\/reviews">Reviews<\/a>/);
    expect(html).not.toContain('class="nn-guide"');
    expect(html).not.toContain("How the ratings work");
    const reviews = html.indexOf('id="nn-reviews"');
    const year = html.indexOf('id="nn-year"');
    const allTime = html.indexOf('id="nn-alltime"');
    const band = html.indexOf('class="nn-band nn-band--quiet"');
    expect(reviews).toBeGreaterThan(0);
    expect(year).toBeGreaterThan(reviews);
    expect(allTime).toBeGreaterThan(year);
    expect(band).toBeGreaterThan(allTime);
    // Each of the three sits in its own full-bleed band of colour, and the all-time favourites
    // each wear a colour world of their own; the decoration is hidden from assistive tech.
    for (const tone of ["reviews", "year"]) expect(html).toMatch(new RegExp(`class="nn-tint nn-tint--${tone}" aria-labelledby="[^"]+" style="--t-h:\\d+;--t-s:[\\d.]+%;--t-l:[\\d.]+%"`));
    expect(html).toMatch(/class="nn-tint nn-tint--alltime nn-deep" aria-labelledby="nn-alltime" style="--t-h:\d+;/);
    expect(html).toContain('<span class="nn-tint__bg" aria-hidden="true"></span>');
    const favourites = html.slice(allTime, band);
    expect(favourites).toMatch(/nn-feature--world nn-world--m\d[^>]*style="[^"]*--w-h:/);
    expect(html.slice(year, allTime)).not.toContain("nn-feature--world");
    // The best of them is the one feature panel, with a second ground of its own; rank is shown
    // by size and colour, so the panel adds no words the other cards do not have.
    expect(favourites.match(/nn-feature--panel/g)?.length).toBe(1);
    expect(favourites).toMatch(/<li class="[^"]*nn-feature--large[^"]*nn-feature--panel nn-deep[^"]*" style="[^"]*--w2-h:\d+;--w2-l:[\d.]+%/);
    // No card on the band is tinted in the sage band's greens or the band's own blue, and
    // neighbours differ clearly.
    const hues = [...favourites.matchAll(/nn-feature--world[^>]*style="[^"]*--w-h:(\d+)/g)].map((m) => Number(m[1]));
    expect(hues.length).toBeGreaterThan(1);
    const apart = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
    hues.forEach((h, i) => {
      expect(apart(h, 100)).toBeGreaterThanOrEqual(58);
      expect(apart(h, 222)).toBeGreaterThanOrEqual(30);
      if (i > 0) expect(apart(h, hues[i - 1])).toBeGreaterThanOrEqual(32);
    });
    expect(html).toMatch(/class="nn-lead nn-deep" aria-labelledby="nn-lead-title" style="[^"]*--w-h:/);
  });

  it("highlights Reviews, not Books, on a review page", () => {
    const html = render("/books/chip-war/review");
    expect(html).toMatch(/is-active" aria-current="page" href="\/reviews"/);
  });
  it("links the journal in the footer only when the header does", () => {
    const footer = (html: string) => html.slice(html.indexOf('<footer class="nn-footer"'));
    const header = (html: string) => html.slice(html.indexOf('<header class="nn-header'), html.indexOf("</header>"));
    const withNotes = render("/");
    expect(header(withNotes)).toContain('href="/journal"');
    expect(footer(withNotes)).toContain('href="/journal"');
    const noNotes = render("/", { ...FIXTURE, journal: [] });
    expect(header(noNotes)).not.toContain('href="/journal"');
    expect(footer(noNotes)).not.toContain('href="/journal"');
    // The journal page itself still shows where you are.
    expect(header(render("/journal", { ...FIXTURE, journal: [] }))).toContain('href="/journal"');
  });

  it("sets the shelf in numbers as one even row from the payload", () => {
    // As the live payload is today: no average (ratings under 8 are private) and no written review.
    const html = render("/", { ...FIXTURE, stats: { ...FIXTURE.stats, average_rating: null, reviews_count: 0 } });
    const row = html.slice(html.indexOf('id="nn-stats"'), html.indexOf("</section>", html.indexOf('id="nn-stats"')));
    expect(row).toMatch(/class="[^"]*nn-stats nn-stats--4/);
    expect(row.match(/class="nn-stats__item"/g)).toHaveLength(4);
    expect(row).toContain("books in progress");
    expect(row).not.toContain("average rating");
  });
});
