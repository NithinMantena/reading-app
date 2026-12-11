// Smoke test: every public route renders to HTML from the fixture without throwing, shows what
// the contract provides and nothing invented.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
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
    expect(html).toContain("Favourites");
    expect(html).toContain("The next ten");
    expect(html).toContain("From the journal");
    expect(html).toContain("Ask my library");
    expect(html).toContain("The Farmer from Merna");
    expect(html).toContain('href="/desk"');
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

  it("never invents a review", () => {
    const html = render("/books/zero-to-one");
    expect(html).toContain("No review yet");
    expect(html).not.toContain("Key ideas");
    expect(render("/books/the-coming-wave")).toContain("Still reading");
  });

  it("renders up-next, journal, ask and not-found pages", () => {
    expect(render("/up-next/steve-jobs")).toContain("Not read yet");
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
});
