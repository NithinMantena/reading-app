import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Arrow, SectionHead } from "../components/Bits";
import { Book3D } from "../components/Book3D";
import { JournalCard } from "../components/JournalCard";
import { BookTile } from "../components/BookTile";
import { Cover } from "../components/Cover";
import { RatingMark } from "../components/Rating";
import { Reveal } from "../components/Reveal";
import { TLink } from "../components/TLink";
import { Wash } from "../components/Wash";
import { byline, formatDate, formatRating, hasReview, isNew, pickHero, starterQuestions, type HeroPick } from "../lib/books";
import { useSiteState, useTitle } from "../site";
import type { PublicBook, PublicSite, PublicStats, PublicUpNext } from "../types";

function heroEyebrow(pick: HeroPick, returning: boolean): string {
  const reviewed = hasReview(pick.book);
  switch (pick.reason) {
    case "new":
      if (returning) return reviewed ? "New review since your last visit" : "New since your last visit";
      return reviewed ? "New review" : "Just finished";
    case "reviewed":
      return "Latest review";
    case "finished":
      return "Most recently finished";
    case "reading":
      return "Reading now";
  }
}

/** Arrivals that have already made their entrance during this page load: once is a delight, twice is a tic. */
const arrived = new Set<string>();

function Hero({ site, pick, returning }: { site: PublicSite; pick: HeroPick | null; returning: boolean }) {
  const book = pick?.book;
  const fresh = pick?.reason === "new";
  const [arriving] = useState(() => Boolean(fresh && book && !arrived.has(book.slug)));
  useEffect(() => {
    if (fresh && book) arrived.add(book.slug);
  }, [fresh, book]);
  const finished = book ? formatDate(book.finished_on, "short") : null;
  const authors = book ? byline(book.authors) : "";
  return (
    <section className="nn-hero" aria-labelledby="nn-hero-title">
      {book && <Wash book={book} className="nn-hero__wash" />}
      <div className="nn-wrap nn-hero__in">
        <div className="nn-hero__intro">
          <h1 id="nn-hero-title" className="nn-hero__tagline">
            {site.profile.tagline || "Books finished, books in progress and books to come."}
          </h1>
        </div>
        {book && pick && (
          <>
            <div className="nn-hero__book">
              <Book3D book={book} to={`/books/${book.slug}`} isNew={fresh} arriving={arriving} stamp={finished ? `Finished ${finished}` : null} />
            </div>
            <div className="nn-hero__feature">
              <p className="nn-eyebrow nn-eyebrow--accent">{heroEyebrow(pick, returning)}</p>
              <h2 className="nn-hero__title">
                <TLink to={`/books/${book.slug}`}>{book.title}</TLink>
              </h2>
              {book.subtitle && <p className="nn-hero__subtitle">{book.subtitle}</p>}
              {authors && <p className="nn-hero__author">{authors}</p>}
              {book.review_headline && <p className="nn-hero__headline">{book.review_headline}</p>}
              <div className="nn-hero__row">
                {book.rating !== null && (
                  <p className="nn-hero__rating">
                    <span className="nn-sr">Rated </span>
                    <span className="nn-hero__rating-num">{formatRating(book.rating)}</span>
                    <span className="nn-hero__rating-of">
                      <span className="nn-sr"> </span>out of 10
                    </span>
                  </p>
                )}
                <TLink to={`/books/${book.slug}`} className="nn-btn">
                  {hasReview(book) ? "Read the review" : "Open the book"}
                  <Arrow />
                </TLink>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function ReadingNow({ books, since, now }: { books: PublicBook[]; since: string | null; now: number }) {
  if (!books.length) return null;
  return (
    <section className="nn-section nn-wrap" aria-labelledby="nn-now">
      <SectionHead id="nn-now" eyebrow="Reading now" title="On the nightstand" />
      <ul className={`nn-nightstand nn-nightstand--${Math.min(books.length, 3)}`}>
        {books.map((b) => {
          const started = formatDate(b.started_on, "short");
          const authors = byline(b.authors);
          return (
            <Reveal as="li" key={b.slug} className="nn-night">
              <TLink to={`/books/${b.slug}`} morph className="nn-night__link">
                <span className="nn-night__cover">
                  <span className="nn-ribbon" aria-hidden="true" />
                  <Cover book={b} decorative />
                </span>
                <span className="nn-night__text">
                  {isNew(b.news_at, since, now) && <span className="nn-night__fresh">Just started</span>}
                  <span className="nn-night__title">{b.title}</span>
                  {authors && <span className="nn-night__author">{authors}</span>}
                  {started && <span className="nn-night__date">Started {started}</span>}
                </span>
              </TLink>
            </Reveal>
          );
        })}
      </ul>
    </section>
  );
}

function RecentlyFinished({ books, since, now }: { books: PublicBook[]; since: string | null; now: number }) {
  if (!books.length) return null;
  return (
    <section className="nn-section nn-wrap" aria-labelledby="nn-recent">
      <SectionHead id="nn-recent" eyebrow="The shelf" title="Recently finished" more={{ to: "/books", label: "Every book" }} />
      <ul className="nn-grid nn-grid--recent">
        {books.map((b) => (
          <BookTile key={b.slug} book={b} detail isNew={isNew(b.news_at, since, now)} />
        ))}
      </ul>
    </section>
  );
}

function Favourites({ books }: { books: PublicBook[] }) {
  if (!books.length) return null;
  return (
    <section className="nn-section nn-favs" aria-labelledby="nn-favs">
      <div className="nn-wrap">
        <SectionHead id="nn-favs" eyebrow="All-time" title="Favourites" />
        <ul className="nn-ledge">
          {books.map((b) => (
            <Reveal as="li" key={b.slug} className="nn-ledge__item">
              <TLink to={`/books/${b.slug}`} morph className="nn-ledge__link">
                <Cover book={b} decorative />
                <span className="nn-ledge__text">
                  <span className="nn-ledge__title">{b.title}</span>
                  {b.rating !== null && <RatingMark value={b.rating} />}
                </span>
              </TLink>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

function UpNext({ books }: { books: PublicUpNext[] }) {
  if (!books.length) return null;
  const count = books.length;
  return (
    <section className="nn-section nn-wrap" aria-labelledby="nn-next">
      <div className="nn-deck">
        <SectionHead id="nn-next" eyebrow="On deck" title={count === 10 ? "The next ten" : "Up next"}>
          <p className="nn-head__note">In the order they are planned to be read.</p>
        </SectionHead>
        <ol className="nn-deck__list" style={{ "--rows": Math.ceil(count / 2) } as CSSProperties}>
          {books.map((b) => {
            const authors = byline(b.authors);
            return (
              <Reveal as="li" key={b.slug} className="nn-deck__item">
                <TLink to={`/up-next/${b.slug}`} morph className="nn-deck__link">
                  <span className="nn-deck__rank" aria-hidden="true">
                    {b.rank}
                  </span>
                  <span className="nn-deck__cover">
                    <Cover book={b} decorative tilt={false} />
                  </span>
                  <span className="nn-deck__text">
                    <span className="nn-deck__title">{b.title}</span>
                    {authors && <span className="nn-deck__author">{authors}</span>}
                  </span>
                </TLink>
              </Reveal>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function JournalTeaser({ site }: { site: PublicSite }) {
  const entries = site.journal.slice(0, 3);
  if (!entries.length) return null;
  const all = [...site.finished, ...site.reading_now];
  return (
    <section className="nn-section nn-wrap" aria-labelledby="nn-journal">
      <SectionHead id="nn-journal" eyebrow="Journal" title="From the journal" more={{ to: "/journal", label: "All notes" }} />
      <ul className="nn-notes">
        {entries.map((e) => (
          <JournalCard key={e.slug} entry={e} book={all.find((b) => b.slug === e.book_slug)} />
        ))}
      </ul>
    </section>
  );
}

function Stats({ stats }: { stats: PublicStats }) {
  const items: Array<{ value: string; label: string }> = [];
  if (stats.finished_count > 0) items.push({ value: String(stats.finished_count), label: stats.first_year ? `books finished since ${stats.first_year}` : "books finished" });
  if (stats.finished_this_year > 0) items.push({ value: String(stats.finished_this_year), label: "finished this year" });
  if (stats.average_rating !== null) items.push({ value: formatRating(stats.average_rating), label: "average rating, out of 10" });
  if (stats.reviews_count > 0) items.push({ value: String(stats.reviews_count), label: stats.reviews_count === 1 ? "review written" : "reviews written" });
  if (!items.length) return null;
  return (
    <section className="nn-section nn-wrap" aria-labelledby="nn-stats">
      <h2 id="nn-stats" className="nn-sr">
        The shelf in numbers
      </h2>
      <Reveal as="dl" kind="fade" className="nn-stats">
        {items.map((it) => (
          <div key={it.label} className="nn-stats__item">
            <dt className="nn-stats__label">{it.label}</dt>
            <dd className="nn-stats__value">{it.value}</dd>
          </div>
        ))}
      </Reveal>
    </section>
  );
}

function AskInvite({ site }: { site: PublicSite }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const starters = useMemo(() => starterQuestions(site, 3), [site]);
  const go = (question: string) => navigate(`/ask?q=${encodeURIComponent(question)}`);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const question = q.trim();
    if (question) go(question);
    else navigate("/ask");
  };
  return (
    <section className="nn-section nn-wrap" aria-labelledby="nn-ask">
      <Reveal kind="fade" className="nn-invite">
        <p className="nn-eyebrow nn-eyebrow--accent">Ask my library</p>
        <h2 id="nn-ask" className="nn-invite__title">
          Curious about something on these shelves?
        </h2>
        <p className="nn-invite__text">Ask a question and an AI will answer from the books, ratings and reviews published here.</p>
        <form className="nn-ask-form" onSubmit={submit}>
          <label className="nn-sr" htmlFor="nn-home-q">
            Your question
          </label>
          <input id="nn-home-q" className="nn-ask-form__input" type="text" maxLength={500} placeholder="Ask about a book, a topic, a rating…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
          <button type="submit" className="nn-btn">
            Ask
            <Arrow />
          </button>
        </form>
        {starters.length > 0 && (
          <ul className="nn-starters" aria-label="Questions to start with">
            {starters.map((s) => (
              <li key={s}>
                <button type="button" className="nn-starter" onClick={() => go(s)}>
                  {s}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Reveal>
    </section>
  );
}

export default function Home({ site }: { site: PublicSite }) {
  const { since, now } = useSiteState();
  useTitle(null);
  const pick = useMemo(() => pickHero(site, since, now), [site, since, now]);
  const recent = useMemo(() => site.finished.filter((b) => b.slug !== pick?.book.slug).slice(0, 6), [site, pick]);
  const favourites = useMemo(() => site.finished.filter((b) => b.favorite), [site]);
  const empty = !site.finished.length && !site.reading_now.length && !site.up_next.length && !site.journal.length;

  return (
    <>
      <Hero site={site} pick={pick} returning={since !== null} />
      {empty && (
        <div className="nn-wrap nn-state">
          <p className="nn-state__text">The shelves are still being set up. Books will appear here as they are finished.</p>
        </div>
      )}
      <ReadingNow books={site.reading_now} since={since} now={now} />
      <RecentlyFinished books={recent} since={since} now={now} />
      <Favourites books={favourites} />
      <UpNext books={site.up_next} />
      <JournalTeaser site={site} />
      <Stats stats={site.stats} />
      {site.ai_enabled && <AskInvite site={site} />}
    </>
  );
}
