// Shared cache keys and fetchers. Views that show the same data share one entry, so
// Home → Discover → Home never refetches the shelves, and the Library's tabs filter a
// single in-memory list instead of asking the server again.
import { api } from "./api";
import { prefetch } from "./cache";
import { fetchAllPages } from "./paging";
import type { Book, Paged } from "./types";

/** Newest change first, the order the desk has always listed books in. */
const byUpdated = (a: Book, b: Book) => b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id);

/**
 * Every book (current or archived), however many: the API returns 500 per page, and the
 * ranking, the wishlist and the library all need the whole list. Pages are read in a stable
 * order (when added, then id) and then sorted newest change first.
 */
export async function allBooks(archived = false): Promise<Paged<Book>> {
  const list = await fetchAllPages((offset, limit) =>
    api.books.list({ limit, offset, sort: "created", order: "asc", archived: archived || undefined }));
  return { ...list, items: list.items.sort(byUpdated) };
}

export const queries = {
  books: { key: "books:all", fetch: () => allBooks(false) },
  booksArchived: { key: "books:archived", fetch: () => allBooks(true) },
  book: (id: string) => ({ key: `books:one:${id}`, fetch: () => api.books.get(id) }),
  readings: { key: "readings:all", fetch: () => fetchAllPages((offset, limit) => api.readings.list({ include_archived: true, limit, offset })) },
  recommendations: { key: "recs", fetch: () => api.recommendations.all() },
  archive: (horizon: string) => ({ key: `recs:archive:${horizon}`, fetch: () => api.recommendations.archive(horizon) }),
  generationConfig: { key: "generation:config", fetch: () => api.generation.config() },
  modelSettings: { key: "generation:models", fetch: () => api.models.get() },
  jobs: { key: "jobs", fetch: () => api.jobs.list() },
  tokens: { key: "tokens", fetch: () => api.tokens.list() },
  feedback: { key: "feedback:list", fetch: () => api.feedback.list({}) },
  feedbackSummary: { key: "feedback:summary", fetch: () => api.preferences.summary() },
  /** Current (not archived) journal entries; the same key the Journal page uses. */
  journal: { key: "journal:active", fetch: () => api.journal.listAll(false) },
  /** Public site name, tagline and visitor Ask settings. */
  publicProfile: { key: "ai:profile", fetch: () => api.publicProfile.get() },
};

/** Warm everything the main tabs need, right after sign-in, so the first click is instant. */
export function prefetchAll(): void {
  prefetch(queries.books.key, queries.books.fetch);
  prefetch(queries.recommendations.key, queries.recommendations.fetch);
  prefetch(queries.readings.key, queries.readings.fetch);
}

export { filterBooks, filterReadings } from "./filters";
