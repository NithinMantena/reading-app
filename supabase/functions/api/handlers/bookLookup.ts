// "Which book is this, and what do we already know?" for the MCP tools (and any other
// client that adds books): Open Library candidates with a cover link and ISBN, the owner's
// matching books so nothing is added twice, and the topics already in use so new books
// reuse them.
import type { Handler } from "../index.ts";
import { appLink, fromPgError } from "../../_shared/db.ts";
import { bad } from "../../_shared/validate.ts";
import { mainTitle, norm, sameAuthors, sameTitle, searchCandidates, serverInit, type BookCandidate } from "../../_shared/openlibrary.ts";

export interface LibraryRow {
  id: string;
  title: string;
  authors: string[] | null;
  isbn: string | null;
  library_status: string;
  topics: string[] | null;
  archived_at: string | null;
}

/** Same title (a different subtitle makes it a different book) and, where both name authors, a shared author. */
function sameBook(r: LibraryRow, title: string, authors: string[]): boolean {
  return sameTitle(r.title, title) && sameAuthors(authors, r.authors ?? []);
}

/**
 * The owner's books that look like what was asked for: the same ISBN, the title (and author)
 * asked for, or a title named inside the free text. Deliberately not matched against the
 * search results, which can include other books by the same author.
 */
export function libraryMatches(rows: LibraryRow[], wanted: { title?: string; author?: string; isbn?: string | null; text?: string }): LibraryRow[] {
  const isbn = wanted.isbn?.replace(/[^0-9Xx]/g, "").toUpperCase() || null;
  const text = wanted.text ? ` ${norm(wanted.text)} ` : "";
  return rows.filter((r) => {
    if (isbn && r.isbn && r.isbn.toUpperCase() === isbn) return true;
    if (wanted.title && sameBook(r, wanted.title, wanted.author ? [wanted.author] : [])) return true;
    const t = mainTitle(r.title);
    return t.length >= 4 && text.includes(` ${t} `);
  });
}

/** Topics on the owner's books, most used first, so new books reuse the same wording. */
export function topicsInUse(rows: LibraryRow[], max = 80): { topic: string; books: number }[] {
  const counts = new Map<string, number>();
  for (const r of rows) for (const t of r.topics ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([topic, books]) => ({ topic, books }))
    .sort((a, b) => b.books - a.books || a.topic.localeCompare(b.topic)).slice(0, max);
}

export const lookup: Handler = async (ctx, _p, _b, url) => {
  const param = (k: string) => url.searchParams.get(k)?.trim().slice(0, 300) || undefined;
  const query = { q: param("q"), title: param("title"), author: param("author"), isbn: param("isbn") };
  if (!query.q && !query.title && !query.isbn) bad("q", "provide q, title or isbn");

  const [found, library] = await Promise.all([
    searchCandidates(query, serverInit(4000, 9000)).catch(() => null),
    ctx.db.from("books").select("id, title, authors, isbn, library_status, topics, archived_at").eq("owner_id", ctx.ownerId),
  ]);
  if (library.error) throw fromPgError(library.error);
  const rows = (library.data ?? []) as LibraryRow[];
  const mine = (r: LibraryRow) => ({
    id: r.id, title: r.title, authors: r.authors ?? [], library_status: r.library_status,
    archived: r.archived_at !== null, app_link: appLink(`/desk/library/${r.id}`),
  });
  // Each candidate says whether the owner already has that very book.
  const candidates = (found ?? []).map((c: BookCandidate) => {
    const own = rows.find((r) => sameBook(r, c.title, c.authors));
    return { ...c, in_library: own ? mine(own) : null };
  });
  const matches = libraryMatches(rows, { title: query.title, author: query.author, isbn: query.isbn, text: query.q });
  return {
    status: 200,
    body: {
      // "unavailable": Open Library could not be reached; the book can still be added without a cover.
      lookup: found === null ? "unavailable" : candidates.length ? "ok" : "no_match",
      candidates,
      // The owner's books matching the search itself; each candidate carries its own in_library.
      in_library: matches.map(mine),
      topics_in_use: topicsInUse(rows),
    },
  };
};
