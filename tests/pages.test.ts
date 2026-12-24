import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FIXTURE } from "../src/public/fixture";
// @ts-expect-error: a build script without types
import { pageHtml, pagesFor, sitemap, SITE_URL } from "../scripts/pages.mjs";

interface Page { path: string; title: string; description: string; share?: string; image: string | null }
const html = readFileSync("index.html", "utf8");
const pages = pagesFor(FIXTURE) as Page[];
const at = (path: string, list = pages) => list.find((p) => p.path === path)!;

describe("a file for every page", () => {
  it("covers each book, review, up-next book and note, once", () => {
    const paths = pages.map((p) => p.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const b of [...FIXTURE.finished, ...FIXTURE.reading_now]) expect(paths).toContain(`books/${b.slug}`);
    for (const b of FIXTURE.up_next) expect(paths).toContain(`up-next/${b.slug}`);
    for (const e of FIXTURE.journal) expect(paths).toContain(`journal/${e.slug}`);
    for (const p of ["", "books", "reviews", "up-next", "journal", "ask", "books/focus/review"]) expect(paths).toContain(p);
  });

  it("still makes the main sections when the library can't be read", () => {
    expect((pagesFor(null) as Page[]).map((p) => p.path)).toEqual(["", "books", "reviews", "up-next", "journal", "ask", "books/chip-war/review", "books/focus/review"]);
  });

  it("gives a book its own title, facts, address and cover", () => {
    const page = at("books/thinking-fast-and-slow");
    expect(page.title).toBe("Thinking, Fast and Slow · Nithin's Nightstand");
    expect(page.description).toBe("By Daniel Kahneman. Finished January 2026, rated 10 out of 10.");
    const out = pageHtml(html, page) as string;
    expect(out).toContain(`<link rel="canonical" href="${SITE_URL}/books/thinking-fast-and-slow" />`);
    expect(out).toContain('<meta property="og:image" content="https://covers.openlibrary.org/b/id/13290711-L.jpg" />');
    expect(out).not.toContain("og:image:width");
    expect(out.match(/<title>/g)).toHaveLength(1);
  });

  it("uses the site's own copy of a cover when the build made one", () => {
    const own = at("books/thinking-fast-and-slow", pagesFor(FIXTURE, () => true) as Page[]);
    expect(own.image).toBe(`${SITE_URL}/covers/id-13290711-L.jpg`);
    expect(pageHtml(html, own)).toContain('<link rel="preload" as="image" href="/covers/id-13290711-L.jpg" />');
  });

  it("never shows a rating under 8, and says nothing for a review that isn't written", () => {
    const book = { ...FIXTURE.finished[0], slug: "x", rating: 6.5, review: null, review_headline: null, review_placeholder: true };
    const made = pagesFor({ ...FIXTURE, finished: [book] }) as Page[];
    expect(at("books/x", made).description).not.toMatch(/rated|6\.5/);
    expect(at("books/x/review", made).description).toBe(at("books/x", made).description);
  });

  it("keeps odd titles from breaking the page, and odd slugs from becoming files", () => {
    const book = { ...FIXTURE.finished[0], slug: "odd", title: `"$&" <script>`, subtitle: null };
    const made = pagesFor({ ...FIXTURE, finished: [book, { ...book, slug: "../up" }] }) as Page[];
    const out = pageHtml(html, at("books/odd", made)) as string;
    expect(out).toContain("&quot;$&amp;&quot; &lt;script&gt;");
    expect(made.some((p) => p.path.includes(".."))).toBe(false);
  });

  it("lists every page in the sitemap", () => {
    expect((sitemap(pages) as string).match(/<loc>/g)).toHaveLength(pages.length);
  });
});

describe("hosting files", () => {
  const redirects = readFileSync("public/_redirects", "utf8").split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split(/\s+/));
  it("shows the app at desk addresses without changing them, and leaves the public pages alone", () => {
    for (const [from, to, code] of redirects) {
      expect([to, code]).toEqual(["/app", "200"]);
      expect(from).toMatch(/^\/(desk|library|queue|discover|preferences|preview)(\/\*)?$/);
    }
    expect(redirects.map((r) => r[0])).toContain("/desk/*");
  });
  it("sends the standard headers, and still lets the desk show the site in its editor", () => {
    const headers = readFileSync("public/_headers", "utf8");
    for (const h of ["X-Content-Type-Options: nosniff", "X-Frame-Options: SAMEORIGIN", "frame-ancestors 'self'", "Strict-Transport-Security", "Permissions-Policy"]) expect(headers).toContain(h);
  });
});
