// Book metadata from Open Library (free, no key), shared by the website and the API.
// Only links are ever stored: cover images load from Open Library's CDN straight to the
// browser, so covers cost no Supabase storage or egress.

const SEARCH = "https://openlibrary.org/search.json";

export function coverUrlForId(coverId: number, size: "S" | "M" | "L" = "M"): string {
  return `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg`;
}

export function norm(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").replace(/^(the|a|an) /, "").trim();
}

/** Title before any subtitle, normalised. */
export function mainTitle(s: string): string {
  return norm(s.split(/[:(]/)[0]);
}

function surname(author: string): string {
  const parts = norm(author).split(" ").filter(Boolean);
  return parts.at(-1) ?? "";
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
}

/** Surname match that tolerates small typos ("Khaneman") and run-together names ("AliceSchroeder"). */
function authorMatches(surnameWanted: string, docAuthors: string[]): boolean {
  const words = norm(docAuthors.join(" ")).split(" ").filter(Boolean);
  const squashed = words.join("");
  if (words.includes(surnameWanted)) return true;
  if (surnameWanted.length >= 6 && words.some((w) => w.length >= 4 && surnameWanted.endsWith(w) && squashed.includes(surnameWanted))) return true;
  return surnameWanted.length >= 5 && words.some((w) => Math.abs(w.length - surnameWanted.length) <= 2 && editDistance(w, surnameWanted) <= 2);
}

/** True when the two author lists could be the same people, or when either list is empty. */
export function sameAuthors(a: string[], b: string[]): boolean {
  const surnames = a.map(surname).filter((s) => s.length > 1);
  return !surnames.length || !b.length || surnames.some((s) => authorMatches(s, b));
}

/** True when two titles name the same book: equal in full, or equal main titles where at most one has a subtitle. */
export function sameTitle(a: string, b: string): boolean {
  const mainA = mainTitle(a), mainB = mainTitle(b);
  if (!mainA || mainA !== mainB) return false;
  const fullA = norm(a), fullB = norm(b);
  return fullA === fullB || fullA === mainA || fullB === mainB;
}

export interface CoverDoc { title?: string; author_name?: string[]; cover_i?: number }

/** Fetch options, or a function giving fresh options for each call (the server uses one for per-call time limits). */
export type FetchInit = RequestInit | (() => RequestInit);

/** One search. null when Open Library does not answer (error status, network failure or time limit). */
async function searchDocs<T>(query: string, init?: FetchInit): Promise<T[] | null> {
  try {
    const res = await fetch(`${SEARCH}?${query}`, typeof init === "function" ? init() : init);
    if (!res.ok) return null;
    return ((await res.json()) as { docs?: T[] }).docs ?? [];
  } catch {
    return null;
  }
}

/** Pick the first result whose title and (when known) author plausibly match the book. */
export function pickCover(book: { title: string; authors: string[] }, docs: CoverDoc[]): number | null {
  const want = mainTitle(book.title);
  if (!want) return null;
  const surnames = book.authors.map(surname).filter((s) => s.length > 1);
  for (const d of docs) {
    if (!d.cover_i || !d.title) continue;
    const got = mainTitle(d.title);
    const titleOk = got === want || (want.length >= 6 && (got.startsWith(want) || want.startsWith(got)) && Math.min(got.length, want.length) >= 6);
    if (!titleOk) continue;
    if (surnames.length && !surnames.some((s) => authorMatches(s, d.author_name ?? []))) continue;
    return d.cover_i;
  }
  return null;
}

function bareIsbn(v: string | null | undefined): string | null {
  const isbn = v?.replace(/[^0-9Xx]/g, "").toUpperCase();
  return isbn && (isbn.length === 10 || isbn.length === 13) ? isbn : null;
}

/**
 * Look up a cover for one book: by ISBN when known, else by title and author.
 * A search that fails is skipped, so one slow call does not lose the others.
 */
export async function findCover(book: { title: string; authors: string[]; isbn: string | null }, init?: FetchInit): Promise<string | null> {
  const fields = "fields=title,author_name,cover_i&limit=5";
  const tries: string[] = [];
  const isbn = bareIsbn(book.isbn);
  if (isbn) tries.push(`isbn=${isbn}`);
  const author = book.authors[0];
  const title = encodeURIComponent(book.title.split(/[:(]/)[0].trim());
  tries.push(`title=${title}${author ? `&author=${encodeURIComponent(author)}` : ""}`);
  // A misspelt author defeats Open Library's author filter; retry on the title alone and let
  // pickCover's typo-tolerant author check decide.
  if (author) tries.push(`title=${title}`);
  for (const q of tries) {
    const docs = await searchDocs<CoverDoc>(`${q}&${fields}`, init);
    if (!docs) continue;
    // An ISBN hit is the edition itself; only the title search needs the plausibility check.
    const id = q.startsWith("isbn=") ? docs.find((d) => d.cover_i)?.cover_i ?? null : pickCover(book, docs);
    if (id) return coverUrlForId(id);
  }
  return null;
}

// ---------------------------------------------------------------------------------------
// Candidate search: "which book does the owner mean?" for the API's /book-lookup.
// ---------------------------------------------------------------------------------------

export interface BookCandidate {
  title: string;
  subtitle: string | null;
  authors: string[];
  first_publish_year: number | null;
  /** An ISBN of one edition of the work (13 digits when available). */
  isbn: string | null;
  cover_url: string | null;
  pages: number | null;
  subjects: string[];
  open_library_url: string;
}

export interface CandidateQuery { q?: string; title?: string; author?: string; isbn?: string }

interface SearchDoc extends CoverDoc {
  key?: string;
  subtitle?: string;
  isbn?: string[];
  first_publish_year?: number;
  number_of_pages_median?: number;
  subject?: string[];
}

export function toCandidate(d: SearchDoc, wantedIsbn?: string | null): BookCandidate | null {
  if (!d.title || !d.key) return null;
  const isbns = d.isbn ?? [];
  return {
    title: d.title,
    subtitle: d.subtitle ?? null,
    authors: [...new Set(d.author_name ?? [])],
    first_publish_year: d.first_publish_year ?? null,
    isbn: (wantedIsbn && isbns.includes(wantedIsbn) ? wantedIsbn : null) ?? isbns.find((i) => i.length === 13) ?? isbns[0] ?? wantedIsbn ?? null,
    cover_url: d.cover_i ? coverUrlForId(d.cover_i) : null,
    pages: d.number_of_pages_median ?? null,
    subjects: (d.subject ?? []).slice(0, 8),
    open_library_url: `https://openlibrary.org${d.key}`,
  };
}

/** Up to `limit` works matching an ISBN, a title (and author), or free text. Throws only when no search got an answer. */
export async function searchCandidates(query: CandidateQuery, init?: FetchInit, limit = 5): Promise<BookCandidate[]> {
  const isbn = bareIsbn(query.isbn);
  const title = query.title?.trim();
  const author = query.author?.trim();
  const q = query.q?.trim();
  const tries: string[] = [];
  if (isbn) tries.push(`isbn=${isbn}`);
  if (title) {
    tries.push(`title=${encodeURIComponent(title)}${author ? `&author=${encodeURIComponent(author)}` : ""}`);
    // A misspelt author defeats the author filter: retry on the title alone, then as free
    // text, which also copes with a title that includes its subtitle.
    if (author) tries.push(`title=${encodeURIComponent(title)}`);
    tries.push(`q=${encodeURIComponent(title)}`);
  }
  if (q) tries.push(`q=${encodeURIComponent(q)}`);
  const fields = "fields=key,title,subtitle,author_name,isbn,cover_i,first_publish_year,number_of_pages_median,subject";
  let reached = false;
  for (const t of tries) {
    const docs = await searchDocs<SearchDoc>(`${t}&${fields}&limit=${limit}`, init);
    if (!docs) continue;
    reached = true;
    const found = docs.map((d) => toCandidate(d, t.startsWith("isbn=") ? isbn : null)).filter((c): c is BookCandidate => c !== null);
    if (found.length) return found;
  }
  if (tries.length && !reached) throw new Error("Open Library did not answer");
  return [];
}

/**
 * Fetch options for server-side calls: a time limit for each call within an overall budget
 * (once the budget is spent, remaining calls fail at once), and a User-Agent, as Open
 * Library asks of scripts.
 */
export function serverInit(perCallMs: number, totalMs: number): () => RequestInit {
  const deadline = Date.now() + totalMs;
  return () => ({
    signal: AbortSignal.timeout(Math.max(1, Math.min(perCallMs, deadline - Date.now()))),
    headers: { "user-agent": "reading-app (personal reading list)" },
  });
}
