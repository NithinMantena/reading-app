import { byline, formatDate, hasReview } from "../lib/books";
import type { PublicBook } from "../types";
import { NewMark } from "./Bits";
import { Cover } from "./Cover";
import { RatingMark } from "./Rating";
import { Reveal } from "./Reveal";
import { TLink } from "./TLink";

interface BookTileProps {
  book: PublicBook;
  isNew?: boolean;
  /** Show the review headline and finish date under the title (home page lists). */
  detail?: boolean;
  as?: "li" | "div";
}

/** A cover with its caption: the unit of every shelf. The whole tile is one link. */
export function BookTile({ book, isNew = false, detail = false, as = "li" }: BookTileProps) {
  const authors = byline(book.authors);
  const reviewed = hasReview(book);
  const finished = detail ? formatDate(book.finished_on, "short") : null;
  return (
    <Reveal as={as} className="nn-tile">
      <TLink to={`/books/${book.slug}`} morph className="nn-tile__link">
        <span className="nn-tile__cover">
          <Cover book={book} decorative />
          {isNew && <NewMark className="nn-tile__new" />}
        </span>
        <span className="nn-tile__text">
          <span className="nn-tile__title">{book.title}</span>
          {authors && <span className="nn-tile__author">{authors}</span>}
          <span className="nn-tile__meta">
            {book.rating !== null && <RatingMark value={book.rating} />}
            {reviewed && <span className="nn-tile__reviewed">Review</span>}
            {finished && <span className="nn-tile__date">{finished}</span>}
          </span>
          {detail && book.review_headline && <span className="nn-tile__headline">{book.review_headline}</span>}
        </span>
      </TLink>
    </Reveal>
  );
}
