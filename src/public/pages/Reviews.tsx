import { useMemo } from "react";
import { Arrow } from "../components/Bits";
import { ReviewCard } from "../components/ReviewCard";
import { TLink } from "../components/TLink";
import { pluralise, reviewsInProgress, writtenReviews } from "../lib/books";
import { useTitle } from "../site";
import type { PublicSite } from "../types";

/**
 * Every review on one page: the front door to the longer pieces. His written reviews lead; review
 * pages that still carry labelled placeholder text follow under a heading of their own, so a
 * stand-in is never presented as a review.
 */
export default function Reviews({ site }: { site: PublicSite }) {
  useTitle("Reviews");
  const books = useMemo(() => writtenReviews(site), [site]);
  const coming = useMemo(() => reviewsInProgress(site), [site]);
  const rated = site.finished.filter((b) => b.rating != null).length;
  const unreviewed = site.finished.length - books.filter((b) => b.status === "finished").length;
  return (
    <div className="nn-wrap nn-reviews">
      <header className="nn-pagehead">
        <p className="nn-eyebrow">Reviews</p>
        <h1 className="nn-h1">Reviews</h1>
        <p className="nn-pagehead__lede">
          Longer pieces on the books that stayed with Nithin, each with its own page. Every review is in his own words.
        </p>
      </header>

      {books.length > 0 ? (
        <ul className={`nn-revlist${books.length === 1 ? " nn-revlist--one" : ""}`} aria-label={pluralise(books.length, "review")}>
          {books.map((b, i) => (
            <ReviewCard key={b.slug} book={b} large={i === 0} index={i} />
          ))}
        </ul>
      ) : (
        <p className="nn-state__text">The first review is on its way.</p>
      )}

      {coming.length > 0 && (
        <section className="nn-revsoon" aria-labelledby="nn-revsoon-title">
          <h2 id="nn-revsoon-title" className="nn-h3">
            {coming.length === 1 ? "A review on the way" : "Reviews on the way"}
          </h2>
          <p className="nn-revsoon__note">{coming.length === 1 ? "Its page is ready; the review itself is still to be written." : "Their pages are ready; the reviews themselves are still to be written."}</p>
          <ul className={`nn-revlist${coming.length === 1 ? " nn-revlist--one" : ""}`}>
            {coming.map((b, i) => (
              <ReviewCard key={b.slug} book={b} index={i} />
            ))}
          </ul>
        </section>
      )}

      <aside className="nn-revmore" aria-label="More on the shelf">
        <p className="nn-revmore__text">
          {unreviewed > 0 && rated > 0
            ? `More reviews are added as books are finished. ${
                rated === site.finished.length
                  ? "Every finished book on the shelf has a rating from his own ranking."
                  : `${rated} of the ${pluralise(site.finished.length, "finished book")} have a rating from his own ranking, and the newest get theirs once he places them.`
              }`
            : "More reviews are added as books are finished."}
        </p>
        <div className="nn-revmore__links">
          <TLink to="/books?rating=9" className="nn-btn nn-btn--quiet">
            Highest rated
            <Arrow />
          </TLink>
          <TLink to="/books" className="nn-more">
            Every book
            <Arrow />
          </TLink>
        </div>
      </aside>
    </div>
  );
}
