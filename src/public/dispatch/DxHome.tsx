// The front page as a reading letter: a cover story with what's on the nightstand beside it, the
// letters (reviews), the stack of what's next on a cobalt block, a wall of favourites, the ledger
// of recent finishes, and the numbers with an invitation to ask.
import { useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { TLink } from "../components/TLink";
import {
  allTimeFavourites,
  automaticLead,
  byline,
  clip,
  favouritesOfYear,
  formatDate,
  hasWrittenReview,
  homeReviews,
  isBookArrival,
  isPlaceholderReview,
  pickLead,
  readingMinutes,
  reviewPath,
  shelfStats,
  starterQuestions,
  type LeadPick,
} from "../lib/books";
import { useSiteState, useTitle } from "../site";
import type { PublicBook, PublicSite } from "../types";
import { ArrowLink, DxHead, Kicker, Plate, Score, two } from "./parts";

function leadLabel(pick: LeadPick, now: number): string {
  const fresh = isBookArrival(pick.book, now);
  switch (pick.reason) {
    case "chosen":
      return pick.book.status === "reading"
        ? "Featured · reading now"
        : "Featured";
    case "best":
      return pick.year === new Date(now).getFullYear()
        ? `The best book of ${pick.year}, so far`
        : `The best book of ${pick.year}`;
    case "reviewed":
      // A placeholder's page is still to be written: never billed as his review.
      if (isPlaceholderReview(pick.book))
        return pick.book.status === "reading"
          ? "Reading now · review to come"
          : "Review to come";
      return fresh ? "New review" : "Latest review";
    case "favorite":
      return "A favourite";
    case "top":
      return "Rated highly";
    case "finished":
      return fresh ? "Just finished" : "Most recently finished";
    case "reading":
      return "Reading now";
  }
}

function CoverStory({
  site,
  pick,
  now,
}: {
  site: PublicSite;
  pick: LeadPick | null;
  now: number;
}) {
  const book = pick?.book;
  const written = book ? hasWrittenReview(book) : false;
  const placeholder = book
    ? isPlaceholderReview(book) && Boolean(book.review)
    : false;
  const reading = site.reading_now.filter((b) => b.slug !== book?.slug);
  return (
    <section className="dx-front dx-wrap" aria-labelledby="dx-lead">
      {book && pick ? (
        <article className="dx-lead">
          <TLink
            to={`/books/${book.slug}`}
            morph
            className="dx-lead__cover"
            aria-hidden="true"
            tabIndex={-1}
          >
            <Plate book={book} size="L" eager />
          </TLink>
          <div className="dx-lead__text">
            <Kicker className="dx-kicker--hi">{leadLabel(pick, now)}</Kicker>
            <h2 id="dx-lead" className="dx-lead__title">
              <TLink to={`/books/${book.slug}`}>{book.title}</TLink>
            </h2>
            {written && book.review_headline ? (
              <p className="dx-lead__dek">“{book.review_headline}”</p>
            ) : (
              book.subtitle &&
              book.subtitle.length <= 70 && (
                <p className="dx-lead__dek">{book.subtitle}</p>
              )
            )}
            <p className="dx-lead__by">by {byline(book.authors)}</p>
            <div className="dx-lead__row">
              {book.rating !== null && <Score value={book.rating} size="l" />}
              <ArrowLink
                to={
                  written || placeholder
                    ? reviewPath(book.slug)
                    : `/books/${book.slug}`
                }
              >
                {written
                  ? "Read the review"
                  : placeholder
                    ? "See the review page"
                    : "Open the book"}
              </ArrowLink>
            </div>
          </div>
        </article>
      ) : (
        <p className="dx-empty">
          The shelves are still being set up. Books will appear here as they are
          finished.
        </p>
      )}
      {reading.length > 0 && (
        <aside className="dx-now" aria-labelledby="dx-now">
          <h2 id="dx-now" className="dx-now__title">
            On the nightstand
          </h2>
          <ol className="dx-now__list">
            {reading.slice(0, 6).map((b) => (
              <li key={b.slug}>
                <TLink to={`/books/${b.slug}`} morph className="dx-now__item">
                  <Plate book={b} size="M" className="dx-plate--s" />
                  <span>
                    <span className="dx-now__name">{b.title}</span>
                    <span className="dx-now__meta">
                      {byline(b.authors)}
                      {b.started_on
                        ? ` · since ${formatDate(b.started_on, "short")}`
                        : ""}
                    </span>
                  </span>
                </TLink>
              </li>
            ))}
          </ol>
          {reading.length > 6 && (
            <p className="dx-now__more">
              and {reading.length - 6} more on the go
            </p>
          )}
        </aside>
      )}
    </section>
  );
}

/** Reviews as a newsletter's list of posts. */
function Letters({ books, chosen }: { books: PublicBook[]; chosen: boolean }) {
  if (!books.length) return null;
  const [first, ...rest] = books;
  return (
    <section className="dx-section dx-wrap" aria-labelledby="dx-letters">
      <DxHead
        id="dx-letters"
        title={chosen ? "A review worth your time" : "Latest reviews"}
        more={{ to: "/reviews", label: "All reviews" }}
      />
      <TLink
        to={reviewPath(first.slug)}
        morph
        className="dx-letter dx-letter--first"
      >
        <Plate book={first} size="M" />
        <span className="dx-letter__body">
          <span className="dx-letter__meta">
            {formatDate(first.review_published_at, "long")} ·{" "}
            {readingMinutes(first.review)} min read
          </span>
          <span className="dx-letter__title">
            {first.review_headline || first.title}
          </span>
          <span className="dx-letter__book">
            On <i>{first.title}</i> by {byline(first.authors)}
          </span>
          {first.review && (
            <span className="dx-letter__lede">{clip(first.review, 240)}</span>
          )}
        </span>
      </TLink>
      {rest.length > 0 && (
        <ul className="dx-letters">
          {rest.slice(0, 4).map((b) => (
            <li key={b.slug}>
              <TLink to={reviewPath(b.slug)} className="dx-letter">
                <span className="dx-letter__meta">
                  {formatDate(b.review_published_at, "short")}
                </span>
                <span className="dx-letter__title">
                  {b.review_headline || b.title}
                </span>
                <span className="dx-letter__book">
                  On <i>{b.title}</i>
                </span>
              </TLink>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The next ten, numbered, on a block of cobalt. */
function TheStack({ site }: { site: PublicSite }) {
  if (!site.up_next.length) return null;
  return (
    <section className="dx-stack" aria-labelledby="dx-stack">
      <div className="dx-wrap">
        <header className="dx-stack__head">
          <h2 id="dx-stack" className="dx-stack__title">
            The stack
          </h2>
          <p className="dx-stack__note">
            The next{" "}
            {site.up_next.length === 1
              ? "book"
              : `${site.up_next.length} books`}
            , in the order I plan to read them.
          </p>
          <TLink to="/up-next" className="dx-more dx-more--light">
            Why each one <span aria-hidden="true">→</span>
          </TLink>
        </header>
        <ol className="dx-stack__list">
          {site.up_next.map((b) => (
            <li key={b.slug}>
              <TLink to={`/up-next/${b.slug}`} className="dx-stack__item">
                <span className="dx-stack__n">{two(b.rank)}</span>
                <span>
                  <span className="dx-stack__name">{b.title}</span>
                  <span className="dx-stack__by">{byline(b.authors)}</span>
                </span>
              </TLink>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Favourites as one spread: this year's best on the left, the all-time shelf on the right. */
function Favourites({
  year,
  yearFavs,
  allTime,
}: {
  year: number;
  yearFavs: PublicBook[];
  allTime: PublicBook[];
}) {
  if (!yearFavs.length && !allTime.length) return null;
  return (
    <section className="dx-section dx-wrap" aria-labelledby="dx-favs">
      <DxHead
        id="dx-favs"
        title="Favourites"
        more={{ to: "/books?rating=9", label: "Highest rated" }}
      />
      <div
        className={`dx-favs${yearFavs.length && allTime.length ? "" : " dx-favs--one"}`}
      >
        {yearFavs.length > 0 && (
          <Wall
            title={`The best of ${year}`}
            books={yearFavs}
            cols={yearFavs.length > 4 ? 3 : 2}
          />
        )}
        {allTime.length > 0 && (
          <Wall title="All time" books={allTime} cols={3} />
        )}
      </div>
    </section>
  );
}

function Wall({
  title,
  books,
  cols,
}: {
  title: string;
  books: PublicBook[];
  cols: number;
}) {
  return (
    <div className="dx-favs__part" style={{ "--cols": cols } as CSSProperties}>
      <h3 className="dx-favs__title">{title}</h3>
      <ul className="dx-wall">
        {books.map((b) => (
          <li key={b.slug}>
            <TLink
              to={hasWrittenReview(b) ? reviewPath(b.slug) : `/books/${b.slug}`}
              morph
              className="dx-wall__item"
            >
              <Plate book={b} size="M" />
              <span className="dx-wall__name">{b.title}</span>
              <span className="dx-wall__by">{byline(b.authors)}</span>
              {b.rating !== null && <Score value={b.rating} size="s" />}
            </TLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Recent finishes as a ledger: date, title, author, score. */
function Ledger({ books, total }: { books: PublicBook[]; total: number }) {
  if (!books.length) return null;
  return (
    <section className="dx-section dx-wrap" aria-labelledby="dx-ledger">
      <DxHead
        id="dx-ledger"
        title="Recently finished"
        more={{ to: "/books", label: `The whole library (${total})` }}
      />
      <ol className="dx-ledger">
        {books.map((b) => (
          <li key={b.slug}>
            <TLink to={`/books/${b.slug}`} className="dx-ledger__row">
              <span className="dx-ledger__date">
                {formatDate(b.finished_on, "short") ?? b.finished_year ?? ""}
              </span>
              <span className="dx-ledger__name">{b.title}</span>
              <span className="dx-ledger__by">{byline(b.authors)}</span>
              <span className="dx-ledger__score">
                {b.rating !== null ? <Score value={b.rating} size="s" /> : null}
              </span>
            </TLink>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Journal({ site }: { site: PublicSite }) {
  const entries = site.journal.slice(0, 3);
  if (!entries.length) return null;
  return (
    <section className="dx-section dx-wrap" aria-labelledby="dx-journal">
      <DxHead
        id="dx-journal"
        title="From the journal"
        more={{ to: "/journal", label: "All notes" }}
      />
      <ul className="dx-letters">
        {entries.map((e) => (
          <li key={e.slug}>
            <TLink to={`/journal/${e.slug}`} className="dx-letter">
              <span className="dx-letter__meta">
                {formatDate(e.published_at, "short")}
              </span>
              <span className="dx-letter__title">{e.title}</span>
              <span className="dx-letter__lede">{e.excerpt}</span>
            </TLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Numbers({ site }: { site: PublicSite }) {
  const items = useMemo(() => shelfStats(site), [site]);
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const starters = useMemo(() => starterQuestions(site, 3), [site]);
  const go = (question: string) =>
    navigate(`/ask?q=${encodeURIComponent(question)}`);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const question = q.trim();
    if (question) go(question);
    else navigate("/ask");
  };
  return (
    <section
      className="dx-section dx-wrap dx-close"
      aria-labelledby={items.length ? "dx-numbers" : undefined}
    >
      {items.length > 0 && (
        <div className="dx-numbers">
          <h2 id="dx-numbers" className="dx-head__title">
            By the numbers
          </h2>
          <dl className="dx-numbers__list">
            {items.map((it) => (
              <div key={it.label}>
                <dt>{it.label}</dt>
                <dd>{it.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {site.ai_enabled && (
        <div className="dx-ask">
          <h2 className="dx-head__title">Ask the library</h2>
          <p className="dx-ask__text">
            Ask a question; an AI answers from the books, scores and reviews
            published here.
          </p>
          <form className="dx-ask__form" onSubmit={submit}>
            <label className="dx-sr" htmlFor="dx-q">
              Your question
            </label>
            <input
              id="dx-q"
              type="text"
              maxLength={500}
              placeholder="What should I read about money?"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              autoComplete="off"
            />
            <button type="submit">Ask</button>
          </form>
          {starters.length > 0 && (
            <ul
              className="dx-ask__starters"
              aria-label="Questions to start with"
            >
              {starters.map((s) => (
                <li key={s}>
                  <button type="button" onClick={() => go(s)}>
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

export default function DxHome({ site }: { site: PublicSite }) {
  const { now } = useSiteState();
  useTitle(null);
  const pick = useMemo(() => pickLead(site, now), [site, now]);
  const { books: reviews, chosen } = useMemo(() => homeReviews(site), [site]);
  const year = useMemo(
    () =>
      automaticLead(site, now)?.book.finished_year ??
      new Date(now).getFullYear(),
    [site, now],
  );
  const { yearFavs, allTime, recent } = useMemo(() => {
    const shown = new Set<string>([pick?.book.slug ?? ""]);
    const yearFavs = favouritesOfYear(site.finished, year, shown, 6);
    for (const b of yearFavs) shown.add(b.slug);
    const allTime = allTimeFavourites(site.finished, shown, 6);
    return {
      yearFavs,
      allTime,
      recent: site.finished
        .filter((b) => b.slug !== pick?.book.slug)
        .slice(0, 8),
    };
  }, [site, year, pick]);
  return (
    <>
      <CoverStory site={site} pick={pick} now={now} />
      <Letters books={reviews} chosen={chosen} />
      <TheStack site={site} />
      <Favourites year={year} yearFavs={yearFavs} allTime={allTime} />
      <Ledger books={recent} total={site.finished.length} />
      <Journal site={site} />
      <Numbers site={site} />
    </>
  );
}
