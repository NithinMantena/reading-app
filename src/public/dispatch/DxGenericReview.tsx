// The review page every book gets unless it has a design of its own: a post in a reading letter.
// A big headline, the book it is about as the dek, a byline with the date and reading time, the
// review set in Newsreader at a comfortable measure with a drop cap, quotations set apart, key
// ideas numbered, and the book itself as a card in the margin (on a phone, under the headline).
//
// Every word comes from the payload. A placeholder review is labelled before its text, is never
// given a byline, a drop cap or a reading time, and once the book is finished its out-of-date
// stand-in text gives way to a plain line saying where things stand.
import { TLink } from "../components/TLink";
import { byline, formatDate, isPlaceholderReview, paragraphs, readingMinutes } from "../lib/books";
import type { ReviewDesignProps } from "../reviews";
import { PlaceholderNotice } from "../reviews/parts";
import { ArrowLink, Kicker, Score } from "./parts";
import "./dispatch-article.css";
import { BackLink, Crumb, FiledUnder, HeroPlate, IdeaNotes, writerName } from "./articleParts";

/** A paragraph that is wholly a quotation (optionally with a dash and its source after it). */
const QUOTATION = /^[“"][\s\S]*[”"](\s*[—–-]\s*[^“”"]{1,80})?$/;

function isQuotation(p: string): boolean {
  return p.length < 600 && QUOTATION.test(p.trim());
}

export default function DxGenericReview({ book, site }: ReviewDesignProps) {
  const placeholder = isPlaceholderReview(book);
  const reading = book.status === "reading";
  const writer = writerName(site);
  const authors = byline(book.authors);
  const finishedDay = formatDate(book.finished_on);
  const finishedOn = finishedDay ?? (book.finished_year ? String(book.finished_year) : null);
  const when = finishedDay ? ` on ${finishedDay}` : book.finished_year ? ` in ${book.finished_year}` : "";
  // Once a placeholder's book is finished, the stand-in text ("reading it now") is out of date.
  const paras = placeholder && !reading ? [`${writer} finished ${book.title}${when}. His review will appear here once he has written it.`] : paragraphs(book.review);
  const published = formatDate(book.review_published_at);
  const minutes = readingMinutes(book.review);
  const headline = book.review_headline?.trim() || null;
  const dropCap = !placeholder && paras.length > 0 && paras[0].length >= 140 && !isQuotation(paras[0]);
  const lede = !placeholder && paras.length >= 3;
  const showScore = !reading && book.rating !== null;

  return (
    <article className="dxa dxa-post" data-design="generic" aria-labelledby="dxa-post-title">
      <div className="dx-wrap">
        <Crumb to={`/books/${book.slug}`} label={book.title} owner={{ kind: "books", slug: book.slug }} extra={{ to: "/reviews", label: "All reviews" }} />
        <div className="dxa-post__grid">
          <header className="dxa-post__head">
            <Kicker className="dx-kicker--hi">{reading ? "Review · while reading" : "Review"}</Kicker>
            <h1 id="dxa-post-title" className="dxa-post__title">
              {headline ?? book.title}
            </h1>
            {headline ? (
              <p className="dxa-post__dek">
                On <cite>{book.title}</cite>
                {authors ? ` by ${authors}` : ""}
              </p>
            ) : (
              (book.subtitle || authors) && (
                <p className="dxa-post__dek">
                  {book.subtitle ?? ""}
                  {authors ? `${book.subtitle ? ", by" : "A book by"} ${authors}` : ""}
                </p>
              )
            )}
            {!placeholder && (
              <p className="dxa-post__byline">
                <span className="dxa-post__writer">Reviewed by {writer}</span>
                {published && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <time dateTime={book.review_published_at ?? undefined}>{published}</time>
                  </>
                )}
                {paras.length > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>{minutes} min read</span>
                  </>
                )}
              </p>
            )}
          </header>

          <aside className="dxa-card" aria-label="The book">
            <div className="dxa-card__plate">
              <HeroPlate book={book} />
            </div>
            <div className="dxa-card__text">
              <p className="dxa-card__title">{book.title}</p>
              {authors && <p className="dxa-card__by">{authors}</p>}
              {showScore && book.rating !== null && (
                <p className="dxa-card__score">
                  <Score value={book.rating} size="m" />
                </p>
              )}
              <p className="dxa-card__when">{reading ? "Reading now" : finishedOn ? `Finished ${finishedOn}` : "Finished"}</p>
              <ArrowLink to={`/books/${book.slug}`} className="dxa-card__more">
                About the book
              </ArrowLink>
            </div>
          </aside>

          <div className={`dxa-essay${placeholder ? " is-placeholder" : ""}`}>
            {placeholder && <PlaceholderNotice className="dxa-essay__notice" />}
            {paras.map((p, i) => {
              if (!placeholder && isQuotation(p)) {
                return (
                  <blockquote key={i} className="dxa-quote">
                    <p>{p}</p>
                  </blockquote>
                );
              }
              const cls = [i === 0 && lede ? "dxa-essay__lede" : "", i === 0 && dropCap ? "dxa-essay__drop" : ""].filter(Boolean).join(" ");
              return (
                <p key={i} className={cls || undefined}>
                  {p}
                  {/* The end mark of a finished piece, after its last word. */}
                  {!placeholder && i === paras.length - 1 && <span className="dxa-essay__end" aria-hidden="true" />}
                </p>
              );
            })}
          </div>

          <IdeaNotes ideas={book.key_ideas} className="dxa-ideas--big" />

          <footer className="dxa-post__foot">
            <FiledUnder topics={book.topics} />
            <p className="dxa-post__links">
              <BackLink to={`/books/${book.slug}`}>Back to {book.title}</BackLink>
              <TLink to="/reviews" className="dxa-quiet">
                All reviews <span aria-hidden="true">→</span>
              </TLink>
              <TLink to="/books" className="dxa-quiet">
                The whole library <span aria-hidden="true">→</span>
              </TLink>
            </p>
          </footer>
        </div>
      </div>
    </article>
  );
}
