import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Arrow, NewMark, SectionHead, Topics } from "../components/Bits";
import { Book3D } from "../components/Book3D";
import { Cover } from "../components/Cover";
import { AboutBlurb, BookRow, FeatureCard, Spines } from "../components/Editorial";
import { JournalCard } from "../components/JournalCard";
import { ReviewCard } from "../components/ReviewCard";
import { Reveal } from "../components/Reveal";
import { TLink } from "../components/TLink";
import { Wash } from "../components/Wash";
import { byline, featuredBooks, formatDate, formatRating, hasReview, isArrival, isBookArrival, isPlaceholderReview, pickLead, pluralise, reviewedBooks, reviewPath, starterQuestions, type LeadPick } from "../lib/books";
import { useReviewDesign } from "../reviews";
import { PlaceholderNotice } from "../reviews/parts";
import { useSiteState, useTitle } from "../site";
import type { PublicBook, PublicSite, PublicStats, PublicUpNext } from "../types";

function leadEyebrow(pick: LeadPick, arrival: boolean): string {
  switch (pick.reason) {
    case "best":
      return pick.year === new Date().getFullYear() ? `My best book of ${pick.year} so far` : `My best book of ${pick.year}`;
    case "reviewed":
      if (isPlaceholderReview(pick.book)) return pick.book.status === "reading" ? "Reading now · review to come" : "Review to come";
      if (pick.book.status === "reading") return "Reading now · latest review";
      return arrival ? "New review" : "Latest review";
    case "favorite":
      return arrival ? "Just finished · a favourite" : "A favourite";
    case "top":
      return arrival ? "Just finished · rated highly" : "Rated highly";
    case "finished":
      return arrival ? "Just finished" : "Most recently finished";
    case "reading":
      return "Reading now";
  }
}

/** Arrivals that have already made their entrance during this page load: once is a delight, twice is a tic. */
const arrived = new Set<string>();

/** The masthead and the lead story: one book, given the room a front page gives its main piece. */
function Lead({ site, pick, now }: { site: PublicSite; pick: LeadPick | null; now: number }) {
  const book = pick?.book;
  const arrival = Boolean(book && isBookArrival(book, now));
  const [arriving] = useState(() => Boolean(arrival && book && !arrived.has(book.slug)));
  useEffect(() => {
    if (arrival && book) arrived.add(book.slug);
  }, [arrival, book]);
  const finished = book ? formatDate(book.finished_on, "short") : null;
  const authors = book ? byline(book.authors) : "";
  const reviewed = book ? hasReview(book) : false;
  // A book with a bespoke review design may lend the front page its motif. Loaded on the side.
  const Flourish = useReviewDesign(reviewed ? book?.slug : null).design?.LeadFlourish;
  const counts = [
    site.finished.length ? pluralise(site.finished.length, "book") + " finished" : "",
    site.reading_now.length ? `${site.reading_now.length} in progress` : "",
    site.up_next.length ? `${site.up_next.length} up next` : "",
  ].filter(Boolean);
  return (
    <section className="nn-lead" aria-labelledby="nn-lead-title">
      {book && <Wash book={book} className="nn-lead__wash" />}
      <div className="nn-wrap nn-lead__in">
        <header className="nn-mast">
          <h1 id="nn-lead-title" className="nn-mast__tagline">
            {site.profile.tagline || "Books finished, books in progress and books to come."}
          </h1>
          <p className="nn-mast__intro">
            Nithin's reading, kept in the open: what he thought of the books he has finished, how each one ranks, what he is reading now and what comes next.
          </p>
          {counts.length > 0 && <p className="nn-mast__counts">{counts.join(" · ")}</p>}
          <SiteGuide site={site} />
          <span className="nn-mast__rule" aria-hidden="true" />
        </header>
        {book && pick && (
          <div className="nn-lead__story">
            <div className="nn-lead__book" data-depth="">
              <div className={`nn-lead__stage${arriving ? "" : " nn-lead__stage--lift"}`}>
                {Flourish && (
                  <span className="nn-lead__flourish" aria-hidden="true">
                    <Flourish book={book} />
                  </span>
                )}
                <Book3D book={book} to={`/books/${book.slug}`} isNew={arrival} arriving={arriving} stamp={finished ? `Finished ${finished}` : null} />
                <span className="nn-lead__sweep" aria-hidden="true" />
              </div>
            </div>
            <div className="nn-lead__text">
              <p className="nn-eyebrow nn-eyebrow--accent nn-lead__eyebrow">{leadEyebrow(pick, arrival)}</p>
              <h2 className="nn-lead__title">
                <TLink to={`/books/${book.slug}`}>{book.title}</TLink>
              </h2>
              {book.subtitle && <p className="nn-lead__subtitle">{book.subtitle}</p>}
              {authors && <p className="nn-lead__author">by {authors}</p>}
              {book.review_headline && <p className="nn-lead__headline">{book.review_headline}</p>}
              {reviewed && isPlaceholderReview(book) && <PlaceholderNotice compact className="nn-lead__placeholder" />}
              {!reviewed && <AboutBlurb text={book.description} max={280} className="nn-lead__about" />}
              <div className="nn-lead__row">
                {book.rating !== null && (
                  <p className="nn-lead__rating">
                    <span className="nn-sr">Rated </span>
                    <span className="nn-lead__rating-num">{formatRating(book.rating)}</span>
                    <span className="nn-lead__rating-of">
                      <span className="nn-sr"> </span>out of 10
                    </span>
                  </p>
                )}
                <TLink to={reviewed ? reviewPath(book.slug) : `/books/${book.slug}`} className="nn-btn">
                  {reviewed ? "Read the review" : "Open the book"}
                  <Arrow />
                </TLink>
              </div>
              <Topics topics={book.topics.slice(0, 4)} />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** The four ways in, named for what a first-time visitor will find behind each. */
function SiteGuide({ site }: { site: PublicSite }) {
  const reviews = reviewedBooks(site).length;
  const items = [
    { to: "/reviews", label: "Reviews", note: reviews ? `${pluralise(reviews, "review")} in his words` : "In his own words" },
    { to: "/books", label: "Books", note: site.finished.length ? `All ${site.finished.length}, rated and searchable` : "Every finished book" },
    { to: "/up-next", label: "Up next", note: site.up_next.length ? `The next ${site.up_next.length}, in order` : "What he reads next" },
    ...(site.ai_enabled ? [{ to: "/ask", label: "Ask", note: "Questions, answered from the shelf" }] : []),
  ];
  return (
    <nav className="nn-guide" aria-label="What's on this site">
      <ul className="nn-guide__list">
        {items.map((it) => (
          <li key={it.to}>
            <TLink to={it.to} className="nn-guide__link">
              <span className="nn-guide__label">
                {it.label}
                <Arrow />
              </span>
              <span className="nn-guide__note">{it.note}</span>
            </TLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Reviews get their own place near the top: the newest first and largest. */
function ReviewsBand({ books }: { books: PublicBook[] }) {
  if (!books.length) return null;
  return (
    <section className="nn-section nn-wrap nn-reviewsband" aria-labelledby="nn-reviews">
      <SectionHead id="nn-reviews" eyebrow="Reviews" title={books.length === 1 ? "The latest review" : "Latest reviews"} more={{ to: "/reviews", label: "All reviews" }}>
        <p className="nn-head__lede">Longer pieces on the books that stayed with him, each with its own page.</p>
      </SectionHead>
      <ul className={`nn-revlist${books.length === 1 ? " nn-revlist--one" : ""}`}>
        {books.slice(0, 3).map((b, i) => (
          <ReviewCard key={b.slug} book={b} large={i === 0} index={i} />
        ))}
      </ul>
    </section>
  );
}

/** How to read a rating, once, where the ratings first appear. */
function RatingKey() {
  return (
    <section className="nn-wrap nn-ratingkey" aria-labelledby="nn-ratingkey">
      <h2 id="nn-ratingkey" className="nn-ratingkey__title">
        How the ratings work
      </h2>
      <p className="nn-ratingkey__text">
        Every finished book is ranked against the others, and the score comes from where it lands, on a scale from 5 to 10.
      </p>
      <ul className="nn-ratingkey__scale">
        <li><b>10</b> changed how he thinks</li>
        <li><b>9</b> highly recommended</li>
        <li><b>7.5</b> average</li>
        <li><b>6</b> not worth reading</li>
        <li><b>5</b> misleading or wrong</li>
      </ul>
    </section>
  );
}

/** Everything in progress as one strip of covers: ten books take one row, not ten cards. */
function Nightstand({ books }: { books: PublicBook[] }) {
  if (!books.length) return null;
  return (
    <section className="nn-band__part" aria-labelledby="nn-now">
      <div className="nn-striphead">
        <h2 id="nn-now" className="nn-striphead__title">
          On the nightstand
        </h2>
        <p className="nn-striphead__note">{books.length === 1 ? "One book in progress" : `${books.length} books in progress`}</p>
      </div>
      <ul className="nn-strip nn-strip--now">
        {books.map((b, i) => (
          <li key={b.slug} className="nn-strip__item" style={{ "--i": Math.min(i, 12) } as CSSProperties}>
            <TLink to={`/books/${b.slug}`} morph className="nn-strip__link">
              <span className="nn-strip__cover">
                <span className="nn-ribbon" aria-hidden="true" />
                <Cover book={b} decorative />
              </span>
              <span className="nn-strip__title">{b.title}</span>
            </TLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The reading queue in order, numbered, in one row. Shown high on the page and never hidden behind a scroll reveal. */
function NextTen({ books, now }: { books: PublicUpNext[]; now: number }) {
  if (!books.length) return null;
  const count = books.length;
  return (
    <section className="nn-band__part" aria-labelledby="nn-next">
      <div className="nn-striphead">
        <h2 id="nn-next" className="nn-striphead__title">
          {count === 10 ? "The next ten" : "Up next"}
        </h2>
        <p className="nn-striphead__note">In the order they are planned to be read</p>
        <TLink className="nn-more nn-striphead__more" to="/up-next">
          See the list
          <Arrow />
        </TLink>
      </div>
      <ol className="nn-strip nn-strip--next">
        {books.map((b, i) => {
          const fresh = isArrival(b.added_at, now);
          return (
            <li key={b.slug} className={`nn-strip__item${fresh ? " is-arrival" : ""}`} style={{ "--i": Math.min(i, 12) } as CSSProperties}>
              <TLink to={`/up-next/${b.slug}`} morph className="nn-strip__link">
                <span className="nn-strip__cover">
                  <span className="nn-strip__rank" aria-hidden="true">
                    {b.rank}
                  </span>
                  <Cover book={b} decorative />
                </span>
                <span className="nn-strip__title">
                  <span className="nn-sr">Number {b.rank}: </span>
                  {b.title}
                </span>
                {fresh && <span className="nn-strip__fresh">New on the list</span>}
              </TLink>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The emphasised pieces: one large, the rest smaller and slightly askew. */
function Features({ books, now }: { books: PublicBook[]; now: number }) {
  if (!books.length) return null;
  const leans = [0, -1.1, 0.8, -0.6, 1];
  return (
    <section className="nn-section nn-wrap" aria-labelledby="nn-features">
      <SectionHead id="nn-features" eyebrow="From the shelf" title="Favourites and highest rated" />
      <ul className={`nn-features nn-features--${Math.min(books.length, 5)}`}>
        {books.map((b, i) => (
          <FeatureCard key={b.slug} book={b} large={i === 0} arrival={isBookArrival(b, now)} lean={leans[i % leans.length]} />
        ))}
      </ul>
    </section>
  );
}

/** The quiet running list, with anything new at the top marked by hand. */
function Recent({ books, rest, total, now }: { books: PublicBook[]; rest: PublicBook[]; total: number; now: number }) {
  if (!books.length && !rest.length) return null;
  const fresh = books.filter((b) => isBookArrival(b, now));
  return (
    <section className="nn-section nn-wrap" aria-labelledby="nn-recent">
      <SectionHead id="nn-recent" eyebrow="The shelf" title="Recently finished" more={{ to: "/books", label: total > 0 ? `All ${total} books` : "Every book" }} />
      {books.length > 0 && (
        <div className="nn-ledger">
          {fresh.length > 0 && <NewMark className="nn-ledger__new" label={fresh.length === 1 ? "1 new" : `${fresh.length} new`} />}
          <ul className="nn-rows nn-rows--two">
            {books.map((b) => (
              <BookRow key={b.slug} book={b} arrival={isBookArrival(b, now)} />
            ))}
          </ul>
        </div>
      )}
      {rest.length > 0 && (
        <Reveal kind="fade" className="nn-shelfrun">
          <p className="nn-shelfrun__label">Further along the shelf</p>
          <Spines books={rest} label="More finished books" />
        </Reveal>
      )}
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
  const { now } = useSiteState();
  useTitle(null);
  const pick = useMemo(() => pickLead(site, now), [site, now]);
  const leadSlug = pick?.book.slug;
  const reviews = useMemo(() => reviewedBooks(site), [site]);
  const features = useMemo(() => {
    const inReviews = new Set(reviews.slice(0, 3).map((b) => b.slug));
    return featuredBooks(site.finished).filter((b) => b.slug !== leadSlug && !inReviews.has(b.slug)).slice(0, 5);
  }, [site, leadSlug, reviews]);
  const { recent, rest } = useMemo(() => {
    const shown = new Set([leadSlug, ...features.map((b) => b.slug), ...reviews.slice(0, 3).map((b) => b.slug)]);
    // Everything not shown above runs on quietly, including emphasised books that did not fit.
    const quiet = site.finished.filter((b) => !shown.has(b.slug));
    return { recent: quiet.slice(0, 8), rest: quiet.slice(8, 30) };
  }, [site, features, leadSlug, reviews]);
  const empty = !site.finished.length && !site.reading_now.length && !site.up_next.length && !site.journal.length;

  return (
    <>
      <Lead site={site} pick={pick} now={now} />
      {empty && (
        <div className="nn-wrap nn-state">
          <p className="nn-state__text">The shelves are still being set up. Books will appear here as they are finished.</p>
        </div>
      )}
      <ReviewsBand books={reviews} />
      {(site.reading_now.length > 0 || site.up_next.length > 0) && (
        <div className="nn-band">
          <div className="nn-wrap nn-band__in">
            <Nightstand books={site.reading_now} />
            <NextTen books={site.up_next} now={now} />
          </div>
        </div>
      )}
      <Features books={features} now={now} />
      {site.finished.some((b) => b.rating !== null) && <RatingKey />}
      <Recent books={recent} rest={rest} total={site.finished.length} now={now} />
      <JournalTeaser site={site} />
      <Stats stats={site.stats} />
      {site.ai_enabled && <AskInvite site={site} />}
    </>
  );
}
