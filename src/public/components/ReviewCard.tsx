import type { CSSProperties } from "react";
import { byline, formatRating, isPlaceholderReview, reviewPath } from "../lib/books";
import { PlaceholderNotice, ReviewStatus } from "../reviews/parts";
import type { PublicBook } from "../types";
import { Arrow } from "./Bits";
import { Cover } from "./Cover";
import { Reveal } from "./Reveal";
import { TLink } from "./TLink";

/**
 * One review as a card: the cover, where the book stands, his headline and the way in.
 * A placeholder keeps its label wherever it appears.
 */
export function ReviewCard({ book, large = false, index = 0 }: { book: PublicBook; large?: boolean; index?: number }) {
  const authors = byline(book.authors);
  const placeholder = isPlaceholderReview(book);
  return (
    <Reveal as="li" className={`nn-revcard${large ? " nn-revcard--large" : ""}`} style={{ "--i": Math.min(index, 8) } as CSSProperties}>
      <TLink to={reviewPath(book.slug)} morph className="nn-revcard__link">
        <span className="nn-revcard__cover" data-depth="">
          <Cover book={book} decorative size={large ? "L" : "M"} />
        </span>
        <span className="nn-revcard__text">
          <ReviewStatus book={book} className="nn-revcard__status" />
          <span className="nn-revcard__title">{book.title}</span>
          {authors && <span className="nn-revcard__author">by {authors}</span>}
          {book.review_headline && <span className="nn-revcard__headline">{book.review_headline}</span>}
          {placeholder && <PlaceholderNotice compact className="nn-revcard__placeholder" />}
          <span className="nn-revcard__go">
            {placeholder ? "See the review page" : "Read the review"}
            <Arrow />
          </span>
          {book.rating !== null && <span className="nn-sr">Rated {formatRating(book.rating)} out of 10.</span>}
        </span>
      </TLink>
    </Reveal>
  );
}
