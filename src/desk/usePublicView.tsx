// Shared hook and link for "what visitors see". Every desk page that shows a public book or
// journal entry uses these, so the links always point at the page the public site really has.
import { useMemo } from "react";
import { useQuery } from "../lib/cache";
import { queries } from "../lib/queries";
import { publicView, type PublicPlace } from "./publicView";
import { publicJournalSlugUrl, publicPlaceUrl } from "./publicLinks";

export function usePublicView(opts: { journal?: boolean; profile?: boolean } = {}) {
  const books = useQuery(queries.books.key, queries.books.fetch);
  const journal = useQuery(opts.journal ? queries.journal.key : null, queries.journal.fetch);
  const profile = useQuery(opts.profile ? queries.publicProfile.key : null, queries.publicProfile.fetch);
  const bookItems = books.data?.items;
  const journalItems = opts.journal ? journal.data?.items : undefined;
  const profileData = opts.profile ? profile.data : undefined;
  const view = useMemo(
    () => (bookItems ? publicView(bookItems, journalItems ?? [], profileData ?? null) : null),
    [bookItems, journalItems, profileData],
  );
  return { books, journal, profile, view };
}

/** A small "View on public site ↗" link that opens the public page in a new tab. */
export function PublicLink({ href, compact = false, label = "View on public site" }: { href: string; compact?: boolean; label?: string }) {
  return (
    <a className={`public-link${compact ? " compact" : ""}`} href={href} target="_blank" rel="noreferrer" title="Opens the public site in a new tab">
      {compact ? "Public page" : label} <span aria-hidden>↗</span>
      {compact && <span className="sr-only"> (opens the public site in a new tab)</span>}
    </a>
  );
}

/** The public link for a book, or nothing when the book is not on the public site. */
export function BookPublicLink({ place, compact = true }: { place: PublicPlace | undefined; compact?: boolean }) {
  return place ? <PublicLink href={publicPlaceUrl(place)} compact={compact} /> : null;
}

/** The public link for a published journal entry, or nothing. */
export function JournalPublicLink({ slug, compact = true }: { slug: string | undefined; compact?: boolean }) {
  return slug ? <PublicLink href={publicJournalSlugUrl(slug)} compact={compact} /> : null;
}
