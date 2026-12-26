import type { CSSProperties } from "react";
import { Cover } from "../components/Cover";
import { OwnerLink } from "../components/OwnerLink";
import { useBookPalette } from "../components/Wash";
import { byline } from "../lib/books";
import { paletteVars } from "../lib/color";
import type { ReviewDesignProps } from "./index";
import { ReviewCrumb, ReviewEssay, ReviewLinks, ReviewStatus } from "./parts";

/**
 * The review page every book gets on day one. Its palette is the book's own: the hue sampled
 * from the cover (or derived from the title) colours the wash, the accent, the rule and the
 * bands of the hero, so no two books look quite alike even before a bespoke design exists.
 */
export default function GenericReview({ book, site }: ReviewDesignProps) {
  const { palette, settled } = useBookPalette(book);
  const authors = byline(book.authors);
  return (
    <article className={`nn-review nn-greview${settled ? " is-settled" : ""}`} data-design="generic" style={paletteVars(palette) as CSSProperties} aria-labelledby="nn-review-book">
      <header className="nn-greview__hero">
        <div className="nn-greview__wash" aria-hidden="true" />
        <div className="nn-greview__bands" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="nn-wrap nn-greview__in">
          <div className="nn-greview__text">
            <div className="nn-greview__crumbs">
              <ReviewCrumb book={book} site={site} />
              <OwnerLink target={{ kind: "books", slug: book.slug }} />
            </div>
            <p className="nn-eyebrow nn-eyebrow--accent">A review of</p>
            <h1 id="nn-review-book" className="nn-greview__title">
              {book.title}
            </h1>
            {book.subtitle && <p className="nn-greview__subtitle">{book.subtitle}</p>}
            {authors && <p className="nn-greview__author">by {authors}</p>}
            <span className="nn-greview__rule" aria-hidden="true" />
          </div>
          <div className="nn-greview__cover" data-depth="">
            <span className="nn-greview__halo" aria-hidden="true" />
            <Cover key={book.slug} book={book} size="L" eager hero />
          </div>
        </div>
      </header>
      <div className="nn-wrap nn-review__body">
        <ReviewStatus book={book} />
        <ReviewEssay book={book} />
        <ReviewLinks book={book} />
      </div>
    </article>
  );
}
