import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { BackCrumb } from "../components/BackCrumb";
import { Arrow, LibraryLink, NewMark, Topics } from "../components/Bits";
import { Cover } from "../components/Cover";
import { BookRow, TierFlag } from "../components/Editorial";
import { OwnerLink } from "../components/OwnerLink";
import { Reveal } from "../components/Reveal";
import { BookPicture, hasScene } from "../components/Scene";
import { TLink } from "../components/TLink";
import { bookPath, byline, clip, findBook, formatDate, formatRating, hasReview, shownRating, hasWrittenReview, isBookArrival, isFeatured, isPlaceholderReview, neighbours, paragraphs, readingMinutes, reviewPath } from "../lib/books";
import { PlaceholderNotice } from "../reviews/parts";
import { useSiteState, useTitle } from "../site";
import type { PublicBook, PublicSite } from "../types";
import NotFound from "./NotFound";

function Dates({ book }: { book: PublicBook }) {
  const started = formatDate(book.started_on);
  const finished = formatDate(book.finished_on);
  const rows: Array<[string, string]> = [];
  if (book.status === "reading") {
    if (started) rows.push(["Started", started]);
  } else {
    if (started && started !== finished) rows.push(["Started", started]);
    if (finished) rows.push(["Finished", finished]);
    else if (book.finished_year) rows.push(["Finished", String(book.finished_year)]);
  }
  if (book.times_read > 1) rows.push(["Read", book.times_read === 2 ? "Twice" : `${book.times_read} times`]);
  if (!rows.length) return null;
  return (
    <dl className="nn-facts">
      {rows.map(([k, v]) => (
        <div key={k} className="nn-facts__row">
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Pager({ prev, next, reading }: { prev: PublicBook | null; next: PublicBook | null; reading: boolean }) {
  if (!prev && !next) return null;
  const side = (book: PublicBook | null, dir: "newer" | "older") =>
    book ? (
      <TLink to={bookPath(book)} morph className={`nn-pager__link nn-pager__link--${dir}`} rel={dir === "newer" ? "prev" : "next"}>
        <span className="nn-pager__cover">
          <Cover book={book} decorative tilt={false} />
        </span>
        <span className="nn-pager__text">
          <span className="nn-pager__dir">
            {dir === "newer" && <Arrow back />}
            {reading ? "Also reading" : dir === "newer" ? "Newer" : "Older"}
            {dir === "older" && <Arrow />}
          </span>
          <span className="nn-pager__title">{book.title}</span>
        </span>
      </TLink>
    ) : (
      <span />
    );
  return (
    <nav className="nn-pager nn-wrap" aria-label="More from the shelf">
      {side(prev, "newer")}
      {side(next, "older")}
    </nav>
  );
}

/** Other finished books that share a topic with this one, emphasised books first. */
function nearby(site: PublicSite, book: PublicBook, max = 4): PublicBook[] {
  if (!book.topics.length) return [];
  const mine = new Set(book.topics);
  return site.finished
    .filter((b) => b.slug !== book.slug)
    .map((b, i) => ({ b, i, shared: b.topics.filter((t) => mine.has(t)).length }))
    .filter((x) => x.shared > 0)
    .sort((x, y) => y.shared - x.shared || Number(isFeatured(y.b)) - Number(isFeatured(x.b)) || x.i - y.i)
    .slice(0, max)
    .map((x) => x.b);
}

/** A published review, set as a long-form essay: headline, standfirst, drop cap, key ideas alongside. */
function Essay({ book }: { book: PublicBook }) {
  const paras = paragraphs(book.review);
  const published = formatDate(book.review_published_at);
  const minutes = readingMinutes(book.review);
  // With enough text, the opening paragraph is set large as the standfirst. Every word is the review's own.
  const standfirst = paras.length >= 3 ? paras[0] : null;
  const rest = standfirst ? paras.slice(1) : paras;
  const split = Math.min(rest.length, rest.length > 3 ? 2 : 1);
  const opening = rest.slice(0, split);
  const closing = rest.slice(split);
  const ideas = book.key_ideas;
  return (
    <section className={`nn-essay${ideas.length ? " nn-essay--ideas" : ""}`} aria-labelledby="nn-review-title">
      <header className="nn-essay__head">
        <p className="nn-eyebrow nn-eyebrow--accent">Review</p>
        {book.review_headline ? (
          <h2 id="nn-review-title" className="nn-essay__headline">
            {book.review_headline}
          </h2>
        ) : (
          <h2 id="nn-review-title" className="nn-sr">
            Review
          </h2>
        )}
        <p className="nn-essay__meta">
          {published && (
            <span>
              Published <time dateTime={book.review_published_at ?? undefined}>{published}</time>
            </span>
          )}
          {paras.length > 0 && <span>{minutes} min read</span>}
        </p>
        <span className="nn-essay__rule" aria-hidden="true" />
      </header>
      {isPlaceholderReview(book) && <PlaceholderNotice className="nn-ressay__notice" />}
      {standfirst && <p className="nn-essay__standfirst">{standfirst}</p>}
      <div className="nn-essay__grid">
        {opening.length > 0 && (
          <div className="nn-prose nn-prose--lead nn-essay__open">
            {opening.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        )}
        {ideas.length > 0 && (
          <aside className="nn-ideas nn-essay__ideas" aria-labelledby="nn-ideas-title">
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
        {closing.length > 0 && (
          <div className="nn-prose nn-essay__rest">
            {closing.map((p, i) => (
              <Reveal as="p" kind="fade" key={i}>
                {p}
              </Reveal>
            ))}
          </div>
        )}
      </div>
      <p className="nn-essay__more">
        <TLink to={reviewPath(book.slug)} className="nn-more">
          Open the review on its own page
          <Arrow />
        </TLink>
      </p>
      <p className="nn-essay__end" aria-hidden="true">
        <svg viewBox="0 0 60 12" width="60" height="12" focusable="false">
          <path d="M2 6h18M40 6h18M30 1.5l4.5 4.5L30 10.5 25.5 6z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </p>
    </section>
  );
}

/**
 * The book page's pointer to a review that lives on its own page: his headline, a few of his
 * opening words (or the placeholder label when the text is a stand-in) and the way in.
 */
function ReviewTeaser({ book }: { book: PublicBook }) {
  const placeholder = isPlaceholderReview(book);
  const excerpt = placeholder ? "" : clip(paragraphs(book.review)[0], 240);
  return (
    <section className="nn-teaser" aria-labelledby="nn-teaser-title">
      <p className="nn-eyebrow nn-eyebrow--accent">Review</p>
      {book.review_headline ? (
        <h2 id="nn-teaser-title" className="nn-teaser__headline">
          {book.review_headline}
        </h2>
      ) : (
        <h2 id="nn-teaser-title" className="nn-sr">
          Review
        </h2>
      )}
      {placeholder && <PlaceholderNotice compact />}
      {excerpt && <p className="nn-teaser__excerpt">{excerpt}</p>}
      {/* A placeholder has a page but nothing to read yet: a quiet way in, not a call to action. */}
      {placeholder ? (
        <TLink to={reviewPath(book.slug)} className="nn-more nn-teaser__more">
          See the review page
          <Arrow />
        </TLink>
      ) : (
        <TLink to={reviewPath(book.slug)} className="nn-btn">
          Read the review
          <Arrow />
        </TLink>
      )}
    </section>
  );
}

export default function BookPage({ site }: { site: PublicSite }) {
  const { slug } = useParams();
  const { now } = useSiteState();
  const book = findBook(site, slug);
  useTitle(book ? book.title : "Not on the shelf");

  const list = book?.status === "reading" ? site.reading_now : site.finished;
  const { prev, next } = useMemo(() => (book ? neighbours(list, book.slug) : { prev: null, next: null }), [book, list]);
  const notes = useMemo(() => (book ? site.journal.filter((j) => j.book_slug === book.slug) : []), [site, book]);
  const similar = useMemo(() => (book ? nearby(site, book) : []), [site, book]);

  if (!book) return <NotFound kind="book" />;

  const authors = byline(book.authors);
  const reviewed = hasReview(book);
  const about = paragraphs(book.description);
  const arrival = isBookArrival(book, now);
  const reading = book.status === "reading";
  const scene = hasScene(book.slug);
  const rating = shownRating(book);

  return (
    <article className={`nn-book ft-book${reviewed ? " nn-book--reviewed" : ""}`} aria-labelledby="nn-book-title">
      {/* The book's scene fills one side; a book without one shows its cover there instead. */}
      <div className="ft-book__art">
        <BookPicture key={book.slug} book={book} hero={!scene} />
      </div>
      <div className="ft-book__leaf">
      <header className={`ft-book__head${scene ? " ft-book__head--scene" : ""}`}>
        <p className="nn-crumb">
          <BackCrumb site={site} fallback={{ to: "/books", label: "The shelf" }} />
          <OwnerLink target={{ kind: "books", slug: book.slug }} />
        </p>
        {scene && (
          <div className="ft-book__cover">
            <Cover key={book.slug} book={book} size="L" eager hero tilt={false} />
          </div>
        )}
        <p className="nn-bookhero__flags">
          {reading ? <span className="nn-flag nn-flag--reading">Reading now</span> : <TierFlag book={book} />}
          {book.favorite && reviewed && <span className="nn-flag nn-flag--favorite">Favorite</span>}
          {arrival && <NewMark />}
        </p>
        <h1 id="nn-book-title" className="ft-book__title">
          {book.title}
        </h1>
        {book.subtitle && <p className="ft-book__subtitle">{book.subtitle}</p>}
        {authors && <p className="ft-book__author">by {authors}</p>}
        {rating !== null && (
          <p className="ft-book__rating">
            <span className="nn-sr">Rated </span>
            <b>{formatRating(rating)}</b>
            <span> out of 10</span>
          </p>
        )}
        <Dates book={book} />
        <Topics topics={book.topics} />
        <LibraryLink book={book} />
        {/* The review below has its own way in when it is a teaser; only his written review earns a button up here. */}
        {hasWrittenReview(book) && !reading && (
          <TLink to={reviewPath(book.slug)} className="nn-btn nn-bookhero__review">
            Read the review
            <Arrow />
          </TLink>
        )}
      </header>

      <div className="nn-book__body">
        {/* A finished book carries its review here too; a book still being read, or a stand-in review, points to the review page. */}
        {reviewed && (reading || isPlaceholderReview(book) ? <ReviewTeaser book={book} /> : <Essay book={book} />)}

        {!reviewed && book.key_ideas.length > 0 && (
          <section className="nn-ideas" aria-labelledby="nn-ideas-title">
            <h2 id="nn-ideas-title" className="nn-ideas__title">
              Key ideas
            </h2>
            <ol className="nn-ideas__quotes">
              {book.key_ideas.map((idea, i) => (
                <li key={i} className="nn-ideas__quote">
                  {idea}
                </li>
              ))}
            </ol>
          </section>
        )}

        {about.length > 0 && (
          <section className={`nn-about${reviewed ? " nn-about--after" : ""}`} aria-labelledby="nn-about-title">
            <h2 id="nn-about-title" className="nn-about__label">
              About the book
            </h2>
            <div className="nn-prose nn-prose--small">
              {about.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            <p className="nn-about__note">A plain summary of what the book covers, not a review.</p>
          </section>
        )}

        {!reviewed && <p className="nn-quietnote">{reading ? "Still being read. No review has been published." : "No review of this book has been published."}</p>}

        {notes.length > 0 && (
          <section className="nn-related" aria-labelledby="nn-related-title">
            <h2 id="nn-related-title" className="nn-h3">
              From the journal
            </h2>
            <ul className="nn-related__list">
              {notes.map((n) => (
                <li key={n.slug}>
                  <TLink to={`/journal/${n.slug}`} className="nn-related__link">
                    <span className="nn-related__title">{n.title}</span>
                    <span className="nn-related__date">{formatDate(n.published_at, "short")}</span>
                  </TLink>
                </li>
              ))}
            </ul>
          </section>
        )}

        {similar.length > 0 && (
          <section className="nn-nearby" aria-labelledby="nn-nearby-title">
            <h2 id="nn-nearby-title" className="nn-h3">
              Nearby on the shelf
            </h2>
            <ul className="nn-rows">
              {similar.map((b) => (
                <BookRow key={b.slug} book={b} showTopics />
              ))}
            </ul>
          </section>
        )}
      </div>
      </div>

      <Pager prev={prev} next={next} reading={reading} />
    </article>
  );
}
