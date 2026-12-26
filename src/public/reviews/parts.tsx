// Shared pieces of every review page, bespoke or generic: the review's words, the placeholder
// label, the reading/rating state and the links back. A design supplies the hero, palette and
// motion around them; scoped CSS custom properties (--accent and friends) recolour these pieces.
import { BackCrumb } from "../components/BackCrumb";
import { Arrow, Topics } from "../components/Bits";
import { Rating } from "../components/Rating";
import { Reveal } from "../components/Reveal";
import { TLink } from "../components/TLink";
import { formatDate, isPlaceholderReview, paragraphs, PLACEHOLDER_LABEL, readingMinutes } from "../lib/books";
import type { PublicBook, PublicSite } from "../types";

/**
 * The calm, always-visible notice that the text on the page is not his review yet.
 * `compact` is the one-line form used in teasers.
 */
export function PlaceholderNotice({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <p className={`nn-placeholder${compact ? " nn-placeholder--compact" : ""}${className ? ` ${className}` : ""}`} role="note">
      <svg className="nn-placeholder__icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
        <path d="M4 20l1.2-4.6L16.6 4a1.9 1.9 0 0 1 2.7 0l.7.7a1.9 1.9 0 0 1 0 2.7L8.6 18.8 4 20zM14.5 6.1l3.4 3.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="nn-placeholder__text">{PLACEHOLDER_LABEL}</span>
    </p>
  );
}

/** Where the book stands: still being read (never a rating), or finished with its date and rating. */
export function ReviewStatus({ book, className }: { book: PublicBook; className?: string }) {
  const reading = book.status === "reading";
  const started = formatDate(book.started_on);
  const finished = formatDate(book.finished_on) ?? (book.finished_year ? String(book.finished_year) : null);
  const showRating = !reading && book.rating !== null;
  if (!reading && !finished && !showRating) return null;
  return (
    <div className={`nn-rstatus${className ? ` ${className}` : ""}`}>
      <p className="nn-rstatus__line">
        {reading ? <span className="nn-flag nn-flag--reading">Reading now</span> : <span className="nn-flag nn-flag--reviewed">Finished</span>}
        {reading && started && <span className="nn-rstatus__when">Started {started}</span>}
        {!reading && finished && <span className="nn-rstatus__when">{finished}</span>}
      </p>
      {showRating && book.rating !== null && <Rating key={book.slug} value={book.rating} />}
    </div>
  );
}

/**
 * The review itself: his headline, his paragraphs, his key ideas, straight from the payload.
 * A placeholder review is set plainly under its notice, without the standfirst or drop cap that
 * would dress it up as the finished piece.
 */
export function ReviewEssay({ book }: { book: PublicBook }) {
  const placeholder = isPlaceholderReview(book);
  // "Review coming": no review text is sent, so the page says plainly where things stand.
  const finishedOn = formatDate(book.finished_on) ?? (book.finished_year ? String(book.finished_year) : null);
  const paras = placeholder
    ? [
        book.status === "finished"
          ? `Nithin finished ${book.title}${finishedOn ? ` on ${finishedOn}` : ""}. His review will appear here once he has written it.`
          : `Nithin is reading ${book.title} now. His review will appear here once he has written it.`,
      ]
    : paragraphs(book.review);
  const published = formatDate(book.review_published_at);
  const minutes = readingMinutes(book.review);
  const standfirst = !placeholder && paras.length >= 3 ? paras[0] : null;
  const rest = standfirst ? paras.slice(1) : paras;
  const ideas = book.key_ideas;
  return (
    <section className={`nn-essay nn-ressay${placeholder ? " is-placeholder" : ""}`} aria-labelledby="nn-review-title">
      <header className="nn-essay__head">
        <p className="nn-eyebrow nn-eyebrow--accent">{book.status === "reading" ? "Review · while reading" : "Review"}</p>
        {book.review_headline ? (
          <h2 id="nn-review-title" className="nn-essay__headline">
            {book.review_headline}
          </h2>
        ) : (
          <h2 id="nn-review-title" className="nn-sr">
            Review
          </h2>
        )}
        {!placeholder && (
          <p className="nn-essay__meta">
            {published && (
              <span>
                Published <time dateTime={book.review_published_at ?? undefined}>{published}</time>
              </span>
            )}
            {paras.length > 0 && <span>{minutes} min read</span>}
          </p>
        )}
        <span className="nn-essay__rule" aria-hidden="true" />
      </header>
      {placeholder && <PlaceholderNotice className="nn-ressay__notice" />}
      {standfirst && <p className="nn-essay__standfirst">{standfirst}</p>}
      {rest.length > 0 && (
        <div className={`nn-prose nn-ressay__text${placeholder ? "" : " nn-prose--lead"}`}>
          {rest.map((p, i) =>
            i < 2 ? (
              <p key={i}>{p}</p>
            ) : (
              <Reveal as="p" kind="fade" key={i}>
                {p}
              </Reveal>
            ),
          )}
        </div>
      )}
      {ideas.length > 0 && (
        <aside className="nn-ideas nn-ressay__ideas" aria-labelledby="nn-ideas-title">
          <h3 id="nn-ideas-title" className="nn-ideas__title">
            Key ideas
          </h3>
          <ol className="nn-ideas__quotes">
            {ideas.map((idea, i) => (
              <Reveal as="li" key={i} className="nn-ideas__quote">
                {idea}
              </Reveal>
            ))}
          </ol>
        </aside>
      )}
    </section>
  );
}

/** The way back: the book's own page and the shelf, plus its topics. */
export function ReviewLinks({ book }: { book: PublicBook }) {
  return (
    <nav className="nn-rlinks" aria-label="More about this book">
      <Topics topics={book.topics} />
      <p className="nn-rlinks__row">
        <TLink to={`/books/${book.slug}`} className="nn-btn nn-btn--quiet">
          <Arrow back />
          About the book
        </TLink>
        <TLink to="/books" className="nn-more">
          The whole shelf
          <Arrow />
        </TLink>
      </p>
    </nav>
  );
}

/** The crumb at the top of a review page: back to wherever it was opened from, and on to the page about the book. */
export function ReviewCrumb({ book, site }: { book: PublicBook; site: PublicSite }) {
  return (
    <p className="nn-crumb nn-rcrumb">
      <BackCrumb site={site} fallback={{ to: "/books", label: "The shelf" }} />
      <TLink to={`/books/${book.slug}`}>About the book</TLink>
    </p>
  );
}
