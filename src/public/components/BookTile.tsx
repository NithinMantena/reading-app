import { bookPath, byline, formatDate, hasWrittenReview, reviewPath } from "../lib/books";
import type { PublicBook } from "../types";
import { Arrow, NewMark } from "./Bits";
import { TierFlag } from "./Editorial";
import { Cover } from "./Cover";
import { RatingMark } from "./Rating";
import { Reveal } from "./Reveal";
import { TLink } from "./TLink";

interface BookTileProps {
  book: PublicBook;
  isNew?: boolean;
  /** Show the review headline and finish date under the title (home page lists). */
  detail?: boolean;
  /** Show why the book is emphasised (review, favourite, rated highly) instead of the plain "Review" tag. */
  flag?: boolean;
  as?: "li" | "div";
}

/** A cover with its caption: the unit of every shelf. The whole tile is one link. */
export function BookTile({ book, isNew = false, detail = false, flag = false, as = "li" }: BookTileProps) {
  const authors = byline(book.authors);
  // Only his written review is offered as one; a labelled placeholder waits on the book's page.
  const reviewed = hasWrittenReview(book);
  const finished = detail ? formatDate(book.finished_on, "short") : null;
  return (
    <Reveal as={as} className={`nn-tile${isNew ? " is-arrival" : ""}`}>
      <TLink to={bookPath(book)} morph className="nn-tile__link">
        <span className="nn-tile__cover">
          <Cover book={book} decorative />
          {isNew && <NewMark className="nn-tile__new" />}
        </span>
        <span className="nn-tile__text">
          <span className="nn-tile__title">{book.title}</span>
          {authors && <span className="nn-tile__author">{authors}</span>}
          <span className="nn-tile__meta">
            {book.rating !== null && <RatingMark value={book.rating} />}
            {flag ? <TierFlag book={book} /> : reviewed && <span className="nn-tile__reviewed">Review</span>}
            {finished && <span className="nn-tile__date">{finished}</span>}
          </span>
          {detail && reviewed && book.review_headline && <span className="nn-tile__headline">{book.review_headline}</span>}
        </span>
      </TLink>
      {reviewed && (
        <TLink to={reviewPath(book.slug)} className="nn-tile__review" aria-label={`Read the review of ${book.title}`}>
          Read the review
          <Arrow />
        </TLink>
      )}
    </Reveal>
  );
}
