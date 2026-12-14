// Draft previews: the desk writes a draft review or journal entry into this browser's storage and
// opens /preview/... on the public site, which lays the draft over the live payload. Nothing is
// sent anywhere; only the browser that wrote the draft can see it.
import type { PublicBook, PublicJournalEntry, PublicSite } from "./types";
import { publicRating } from "@shared/publicTypes";

export const PREVIEW_KEY = "nn.preview.v1";
const KEY = PREVIEW_KEY;
/** A draft left in storage longer than this is ignored (and dropped), so an old one can't linger. */
export const PREVIEW_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type PreviewDraft =
  | { kind: "book"; book: PublicBook; written_at: string }
  | { kind: "journal"; entry: PublicJournalEntry; written_at: string };

export function writePreview(draft: PreviewDraft): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    /* storage blocked: the preview page will say there is nothing to show */
  }
}

/** Removes any stored draft (on sign-out, or when it has gone stale). */
export function clearPreview(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: nothing stored */
  }
}

/** True when the draft was written within the last 24 hours (a missing or bad timestamp is stale). */
export function isFreshPreview(d: Pick<PreviewDraft, "written_at">, now = Date.now()): boolean {
  const at = typeof d.written_at === "string" ? Date.parse(d.written_at) : NaN;
  return Number.isFinite(at) && now - at <= PREVIEW_MAX_AGE_MS;
}

export function readPreview(): PreviewDraft | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as PreviewDraft;
    if (!d || !(d.kind === "book" ? d.book?.slug : d.kind === "journal" ? d.entry?.slug : false)) return null;
    if (!isFreshPreview(d)) {
      clearPreview();
      return null;
    }
    return d;
  } catch {
    return null;
  }
}

/** The live site with the draft laid over it. Never cached or sent anywhere. */
export function mergePreview(site: PublicSite, draft: PreviewDraft): PublicSite {
  if (draft.kind === "journal") {
    const journal = [draft.entry, ...site.journal.filter((e) => e.slug !== draft.entry.slug)];
    return { ...site, journal };
  }
  const d = draft.book;
  const overlay = (b: PublicBook): PublicBook =>
    b.slug === d.slug
      ? {
          ...b,
          rating: publicRating(d.rating ?? b.rating),
          review_headline: d.review_headline,
          review: d.review,
          key_ideas: d.key_ideas,
          review_published_at: d.review_published_at ?? b.review_published_at,
          // The draft is his own text: it says so itself, whatever the live review is flagged as.
          review_placeholder: d.review_placeholder ?? b.review_placeholder,
          favorite: d.favorite,
        }
      : b;
  const inFinished = site.finished.some((b) => b.slug === d.slug);
  const inReading = site.reading_now.some((b) => b.slug === d.slug);
  return {
    ...site,
    finished: inFinished ? site.finished.map(overlay) : inReading ? site.finished : [d, ...site.finished],
    reading_now: inReading ? site.reading_now.map(overlay) : site.reading_now,
  };
}

/** First words of a body, for the card under the journal list. */
export function excerptOf(body: string, max = 220): string {
  const flat = body.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).trimEnd()}…`;
}
