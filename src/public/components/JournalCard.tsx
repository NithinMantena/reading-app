import { formatDate } from "../lib/books";
import type { PublicBook, PublicJournalEntry } from "../types";
import { Cover } from "./Cover";
import { Reveal } from "./Reveal";
import { TLink } from "./TLink";

/** A journal note as a sheet of paper that unfolds the first time it scrolls into view. */
export function JournalCard({ entry, book }: { entry: PublicJournalEntry; book?: PublicBook }) {
  return (
    <Reveal as="li" kind="unfold" className="nn-note">
      <TLink to={`/journal/${entry.slug}`} className="nn-note__link">
        <span className="nn-note__date">{formatDate(entry.published_at, "long")}</span>
        <span className="nn-note__title">{entry.title}</span>
        {entry.excerpt && <span className="nn-note__excerpt">{entry.excerpt}</span>}
        {book && (
          <span className="nn-note__book">
            <span className="nn-note__book-cover">
              <Cover book={book} decorative tilt={false} />
            </span>
            <span>
              On <em>{book.title}</em>
            </span>
          </span>
        )}
      </TLink>
    </Reveal>
  );
}
