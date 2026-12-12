import { useMemo } from "react";
import { Arrow } from "../components/Bits";
import { ReviewCard } from "../components/ReviewCard";
import { TLink } from "../components/TLink";
import { pluralise, reviewedBooks } from "../lib/books";
import { useTitle } from "../site";
import type { PublicSite } from "../types";

/** Every review on one page: the front door to the longer pieces. */
export default function Reviews({ site }: { site: PublicSite }) {
  useTitle("Reviews");
  const books = useMemo(() => reviewedBooks(site), [site]);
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
