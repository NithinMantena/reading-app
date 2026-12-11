import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { Arrow, Topics } from "../components/Bits";
import { Cover } from "../components/Cover";
import { Rating } from "../components/Rating";
import { Reveal } from "../components/Reveal";
import { TLink } from "../components/TLink";
import { Wash } from "../components/Wash";
import { byline, findBook, formatDate, hasReview, isNew, neighbours, paragraphs } from "../lib/books";
import { useSiteState, useTitle } from "../site";
import type { PublicBook, PublicSite } from "../types";
import NotFound from "./NotFound";

function Dates({ book }: { book: PublicBook }) {
  const started = formatDate(book.started_on);
  const finished = formatDate(book.finished_on);
  const rows: Array<[string, string]> = [];
  if (book.status === "reading") {
    rows.push(["Status", "Reading now"]);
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
      <TLink to={`/books/${book.slug}`} morph className={`nn-pager__link nn-pager__link--${dir}`} rel={dir === "newer" ? "prev" : "next"}>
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

export default function BookPage({ site }: { site: PublicSite }) {
  const { slug } = useParams();
  const { since, now } = useSiteState();
  const book = findBook(site, slug);
  useTitle(book ? book.title : "Not on the shelf");

  const list = book?.status === "reading" ? site.reading_now : site.finished;
  const { prev, next } = useMemo(() => (book ? neighbours(list, book.slug) : { prev: null, next: null }), [book, list]);
  const notes = useMemo(() => (book ? site.journal.filter((j) => j.book_slug === book.slug) : []), [site, book]);

  if (!book) return <NotFound kind="book" />;

  const authors = byline(book.authors);
  const review = paragraphs(book.review);
  const reviewed = hasReview(book);
  const about = paragraphs(book.description);
  const fresh = isNew(book.news_at, since, now);
  const published = formatDate(book.review_published_at);

  return (
    <article className="nn-book" aria-labelledby="nn-book-title">
      <header className="nn-bookhero">
        <Wash book={book} className="nn-bookhero__wash" />
        <div className="nn-wrap nn-bookhero__in">
          <div className="nn-bookhero__cover">
            <Cover key={book.slug} book={book} size="L" eager hero />
          </div>
          <div className="nn-bookhero__text">
            <p className="nn-crumb">
              <TLink to="/books">
                <Arrow back />
                The shelf
              </TLink>
              {fresh && book.status === "finished" && <span className="nn-crumb__new">New</span>}
            </p>
            <h1 id="nn-book-title" className="nn-bookhero__title">
              {book.title}
            </h1>
            {book.subtitle && <p className="nn-bookhero__subtitle">{book.subtitle}</p>}
            {authors && <p className="nn-bookhero__author">by {authors}</p>}
            {book.favorite && <p className="nn-fav">An all-time favourite</p>}
            {book.rating !== null && <Rating key={book.slug} value={book.rating} />}
            <Dates book={book} />
            <Topics topics={book.topics} />
          </div>
        </div>
      </header>

      <div className="nn-wrap nn-book__body">
        {reviewed ? (
          <section className="nn-review" aria-labelledby="nn-review-title">
            <p className="nn-eyebrow nn-eyebrow--accent">Review</p>
            {book.review_headline ? (
              <Reveal as="h2" id="nn-review-title" className="nn-review__headline">
                {book.review_headline}
              </Reveal>
            ) : (
              <h2 id="nn-review-title" className="nn-sr">
                Review
              </h2>
            )}
            <div className="nn-prose nn-prose--lead">
              {review.map((p, i) => (
                <Reveal as="p" key={i}>
                  {p}
                </Reveal>
              ))}
            </div>
            {published && <p className="nn-review__date">Published {published}</p>}
          </section>
        ) : (
          <section className="nn-noreview" aria-labelledby="nn-review-title">
            <svg className="nn-noreview__pen" viewBox="0 0 48 48" width="40" height="40" aria-hidden="true" focusable="false">
              <path d="M8 40l3-11L32 8l8 8-21 21-11 3zM28 12l8 8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h2 id="nn-review-title" className="nn-noreview__title">
              {book.status === "reading" ? "Still reading" : "No review yet"}
            </h2>
            <p className="nn-noreview__text">
              {book.status === "reading" ? "This one is on the nightstand. A review may follow once it is finished." : "A review for this book has not been published. If one is written, it will appear here."}
            </p>
          </section>
        )}

        {book.key_ideas.length > 0 && (
          <section className="nn-ideas" aria-labelledby="nn-ideas-title">
            <h2 id="nn-ideas-title" className="nn-h3">
              Key ideas
            </h2>
            <ol className="nn-ideas__list">
              {book.key_ideas.map((idea, i) => (
                <Reveal as="li" key={i} className="nn-ideas__item">
                  {idea}
                </Reveal>
              ))}
            </ol>
          </section>
        )}

        {about.length > 0 && (
          <section className="nn-about" aria-labelledby="nn-about-title">
            <h2 id="nn-about-title" className="nn-h3">
              About the book
            </h2>
            <div className="nn-prose nn-prose--small">
              {about.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </section>
        )}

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
      </div>

      <Pager prev={prev} next={next} reading={book.status === "reading"} />
    </article>
  );
}
