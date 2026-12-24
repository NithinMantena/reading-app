// The site's pages as files: one HTML file per book, review, up-next book and journal note, each
// with its own title, description, address and picture for search engines and link previews.
// The app draws the page itself; only the <head> differs. Made from the public payload at build
// time, so a book added later opens through 404.html until the next daily rebuild.
// Everything here is a fact already on the site. It never says anything on Nithin's behalf.

export const SITE_URL = "https://nithins-nightstand.pages.dev";
const PUBLIC_MIN_RATING = 8;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const escapeHtml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const byline = (authors) => {
  const names = (authors ?? []).map((a) => String(a).trim()).filter(Boolean);
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
};

const month = (iso) => {
  const m = /^(\d{4})-(\d{2})/.exec(iso ?? "");
  return m && MONTHS[Number(m[2]) - 1] ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : null;
};

/** Cuts a text at a word end. */
const clip = (s, max = 200) => {
  const flat = String(s ?? "").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).trimEnd()}…`;
};

/** The cover's address: the site's own copy when the build made one, else the original. */
function picture(coverUrl, hasFile) {
  if (typeof coverUrl !== "string" || !/^https:\/\//.test(coverUrl)) return null;
  const m = /^https:\/\/covers\.openlibrary\.org\/b\/([a-z]+)\/([A-Za-z0-9]+)-[SML]\.jpg/i.exec(coverUrl);
  if (!m) return coverUrl;
  const own = `covers/${m[1].toLowerCase()}-${m[2]}-L.jpg`;
  return hasFile(own) ? `${SITE_URL}/${own}` : `https://covers.openlibrary.org/b/${m[1]}/${m[2]}-L.jpg`;
}

function bookFacts(b) {
  const by = byline(b.authors);
  const finished = b.status === "reading" ? "Reading now" : month(b.finished_on) ? `Finished ${month(b.finished_on)}` : b.finished_year ? `Finished ${b.finished_year}` : "Finished";
  // The server withholds ratings under 8; the same rule again, so a change there can't leak one here.
  const rating = typeof b.rating === "number" && b.rating >= PUBLIC_MIN_RATING ? `, rated ${b.rating} out of 10` : "";
  return `${by ? `By ${by}. ` : ""}${finished}${rating}.`;
}

/** Every page of the site: { path, title, description, image, book }. `path` has no leading slash; "" is home. */
export function pagesFor(site, hasFile = () => false) {
  const name = site?.profile?.name || "Nithin's Nightstand";
  const titled = (t) => `${t} · ${name}`;
  const pages = [
    { path: "", title: name, description: "Nithin's Nightstand: the books Nithin has finished, his reviews and ratings, what he is reading now and what is up next." },
    { path: "books", title: titled("Books"), description: "Every book Nithin has finished, on one big table: by year, by topic or as a list to search." },
    { path: "reviews", title: titled("Reviews"), description: "Nithin's book reviews and ratings." },
    { path: "up-next", title: titled("Up next"), description: "The ten books Nithin plans to read next, in order." },
    { path: "journal", title: titled("Journal"), description: "Short notes from Nithin's reading, newest first." },
    { path: "ask", title: titled("Ask my library"), description: "Ask an AI about the books, ratings and reviews on Nithin's Nightstand." },
    // These two have pages of their own design, whether or not the payload could be read.
    { path: "books/chip-war/review", title: titled("Chip War, a review"), description: "A review on Nithin's Nightstand." },
    { path: "books/focus/review", title: titled("Focus, a review"), description: "A review on Nithin's Nightstand." },
  ].map((p) => ({ ...p, image: null }));
  const put = (page) => {
    const i = pages.findIndex((p) => p.path === page.path);
    if (i >= 0) pages[i] = page;
    else pages.push(page);
  };
  for (const b of [...(site?.finished ?? []), ...(site?.reading_now ?? [])]) {
    if (!SLUG.test(b?.slug ?? "")) continue;
    const image = picture(b.cover_url, hasFile);
    const full = b.subtitle ? `${b.title}: ${b.subtitle}` : b.title;
    put({ path: `books/${b.slug}`, title: titled(b.title), share: full, description: bookFacts(b), image });
    const written = !b.review_placeholder && Boolean(b.review?.trim() || b.review_headline?.trim());
    if (written || b.review_placeholder) {
      const said = written ? clip(b.review_headline || b.review) : "";
      put({ path: `books/${b.slug}/review`, title: titled(`${b.title}, a review`), share: `${b.title}, a review`, description: said || bookFacts(b), image });
    }
  }
  for (const b of site?.up_next ?? []) {
    if (!SLUG.test(b?.slug ?? "")) continue;
    const by = byline(b.authors);
    put({ path: `up-next/${b.slug}`, title: titled(b.title), share: b.subtitle ? `${b.title}: ${b.subtitle}` : b.title, description: `${by ? `By ${by}. ` : ""}On Nithin's list to read next.`, image: picture(b.cover_url, hasFile) });
  }
  for (const e of site?.journal ?? []) {
    if (!SLUG.test(e?.slug ?? "")) continue;
    put({ path: `journal/${e.slug}`, title: titled(e.title), share: e.title, description: clip(e.excerpt || e.body), image: null });
  }
  return pages;
}

export const pageUrl = (path) => `${SITE_URL}/${path}`;

/** The app's HTML with this page's own title, description, address and picture. */
export function pageHtml(html, page) {
  const share = escapeHtml(page.share ?? page.title);
  const description = escapeHtml(page.description);
  const url = escapeHtml(pageUrl(page.path));
  const swap = (from, re, to) => {
    if (!re.test(from)) throw new Error(`index.html has nothing matching ${re}`);
    return from.replace(re, () => to);
  };
  let out = swap(html, /<title>[^<]*<\/title>/, `<title>${escapeHtml(page.title)}</title>`);
  out = swap(out, /<meta name="description"[^>]*>/, `<meta name="description" content="${description}" />`);
  out = swap(out, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${share}" />`);
  out = swap(out, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${description}" />`);
  if (page.image) {
    out = swap(out, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${escapeHtml(page.image)}" />`);
    out = swap(out, /<meta name="twitter:card"[^>]*>/, `<meta name="twitter:card" content="summary" />`);
    out = out.replace(/\s*<meta property="og:image:(?:width|height|alt)"[^>]*>/g, "");
  }
  // The picture at the top of a book's page, when the site holds its own copy: fetched with the page, not after the app.
  if (page.image?.startsWith(`${SITE_URL}/`)) out = out.replace("</head>", () => `  <link rel="preload" as="image" href="${escapeHtml(page.image.slice(SITE_URL.length))}" />\n  </head>`);
  return out.replace("</head>", () => `  <link rel="canonical" href="${url}" />\n    <meta property="og:url" content="${url}" />\n  </head>`);
}

export function sitemap(pages) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${escapeHtml(pageUrl(p.path))}</loc></url>`).join("\n")}\n</urlset>\n`;
}
