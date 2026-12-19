// A book's own page in the Dispatch design, set as an article: a kicker with where the book
// stands, the title as a headline with the subtitle as its dek, the cover as a print block that
// stays beside the text, the score, the way into his review, the plain description, key ideas,
// journal notes, books nearby on the shelf, and the books either side of it.
import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { TLink } from "../components/TLink";
import {
  byline,
  clip,
  findBook,
  formatDate,
  hasReview,
  isBookArrival,
  isPlaceholderReview,
  neighbours,
  paragraphs,
  readingMinutes,
  reviewPath,
  timesReadLabel,
} from "../lib/books";
import { PlaceholderNotice } from "../reviews/parts";
import { useSiteState, useTitle } from "../site";
import type { PublicBook, PublicSite } from "../types";
import { AboutBook, Crumb, FiledUnder, HeroPlate, IdeaNotes, Label, MiniWall, Pager, nearbyBooks } from "./articleParts";
import NotFound from "./DxNotFound";
import { ArrowLink, DxHead, Kicker, Score } from "./parts";
import "./dispatch-article.css";

const DAY = 86_400_000;

/** "Finished 6 May 2026", "Just finished 11 December 2026" or "Reading now". */
function statusLine(book: PublicBook, now: number): string {
  if (book.status === "reading") return "Reading now";
  const finished = formatDate(book.finished_on) ?? (book.finished_year ? String(book.finished_year) : null);
  const word = isBookArrival(book, now) ? "Just finished" : "Finished";
  return finished ? `${word} ${finished}` : word;
}

/** How long a book has been on the nightstand: "3 days", "1 day", "Since today". Null without a start date. */
function daysReading(startedOn: string | null, now: number): string | null {
  if (!startedOn) return null;
  const at = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(startedOn) ? `${startedOn}T12:00:00Z` : startedOn);
  if (Number.isNaN(at) || at > now + DAY) return null;
  const days = Math.floor((now - at) / DAY);
  if (days < 1) return "Since today";
  return days === 1 ? "1 day" : `${days.toLocaleString("en-GB")} days`;
}

/**
 * The plain facts beside the cover. Finished: the score, when he started (when that is not the
 * finish day) and how often he has read it. Reading: when he started and for how long, never a score.
 */
function Facts({ book, now }: { book: PublicBook; now: number }) {
  const reading = book.status === "reading";
  const started = formatDate(book.started_on);
  const finished = formatDate(book.finished_on);
  const again = timesReadLabel(book.times_read);
  const rows: Array<[string, string]> = [];
  if (started && (reading || started !== finished)) rows.push(["Started", started]);
  if (reading) {
    const days = daysReading(book.started_on, now);
    if (days) rows.push(["On the nightstand", days]);
  }
  if (again) {
    const times = again.replace(/^Read /, "");
    rows.push(["Read", times.charAt(0).toUpperCase() + times.slice(1)]);
  }
  // A book still being read never shows a score.
  const score = !reading && book.rating !== null ? book.rating : null;
  if (score === null && !rows.length) return null;
  return (
    <dl className="dxa-facts">
      {score !== null && (
        <div className="dxa-facts__score">
          <dt className="dx-sr">Score</dt>
          <dd>
            <Score value={score} size="l" />
          </dd>
        </div>
      )}
      {rows.map(([k, v]) => (
        <div key={k} className="dxa-facts__item">
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The way into his review. A review in his words gets its headline, his opening lines and "Read
 * the review". A placeholder gets its label and one quiet link to its page, and none of its text:
 * the stand-in words are never shown here as if they were his.
 */
function ReviewEntry({ book }: { book: PublicBook }) {
  const path = reviewPath(book.slug);
  if (isPlaceholderReview(book)) {
    return (
      <section className="dxa-entry dxa-entry--soon" aria-labelledby="dxa-entry-title">
        <p className="dxa-entry__meta">The review</p>
        {book.review_headline ? (
          <h2 id="dxa-entry-title" className="dxa-entry__title">
            {book.review_headline}
          </h2>
        ) : (
          <h2 id="dxa-entry-title" className="dx-sr">
            The review
          </h2>
        )}
        <PlaceholderNotice compact className="dxa-entry__notice" />
        <p className="dxa-entry__go">
          <TLink to={path} className="dxa-quiet">
            See the review page <span aria-hidden="true">→</span>
          </TLink>
        </p>
      </section>
    );
  }
  const lede = clip(paragraphs(book.review)[0], 260);
  const published = formatDate(book.review_published_at);
  return (
    <section className="dxa-entry" aria-labelledby="dxa-entry-title">
      <p className="dxa-entry__meta">
        {book.status === "reading" ? "Notes while reading" : "The review"}
        {published && <> · {published}</>}
        {book.review && <> · {readingMinutes(book.review)} min read</>}
      </p>
      <h2 id="dxa-entry-title" className="dxa-entry__title">
        <TLink to={path}>{book.review_headline || `On ${book.title}`}</TLink>
      </h2>
      {lede && <p className="dxa-entry__lede">{lede}</p>}
      <p className="dxa-entry__go">
        <ArrowLink to={path}>Read the review</ArrowLink>
      </p>
    </section>
  );
}

function JournalNotes({ site, book }: { site: PublicSite; book: PublicBook }) {
  const notes = site.journal.filter((j) => j.book_slug === book.slug);
  if (!notes.length) return null;
  return (
    <section className="dxa-notes" aria-labelledby="dxa-notes-title">
      <Label id="dxa-notes-title">From the journal</Label>
      <ul className="dxa-notes__list">
        {notes.map((n) => (
          <li key={n.slug}>
            <TLink to={`/journal/${n.slug}`} className="dxa-notes__link">
              <span className="dxa-notes__title">{n.title}</span>
              <span className="dxa-notes__date">{formatDate(n.published_at, "short")}</span>
            </TLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function DxBook({ site }: { site: PublicSite }) {
  const { slug } = useParams();
  const { now } = useSiteState();
  const book = findBook(site, slug);
  useTitle(book ? book.title : "Not on the shelf");

  const list = book?.status === "reading" ? site.reading_now : site.finished;
  const { prev, next } = useMemo(() => (book ? neighbours(list, book.slug) : { prev: null, next: null }), [book, list]);
  const similar = useMemo(() => (book ? nearbyBooks(site, book) : []), [site, book]);

  if (!book) return <NotFound kind="book" />;

  const authors = byline(book.authors);
  const reading = book.status === "reading";

  return (
    <article className="dxa dxa-book" aria-labelledby="dxa-title">
      <div className="dx-wrap">
        <Crumb to="/books" label="The library" owner={{ kind: "books", slug: book.slug }} />
        <header className="dxa-head">
          <div className="dxa-kickers">
            <Kicker className="dx-kicker--hi">{statusLine(book, now)}</Kicker>
            {book.favorite && <p className="dxa-flag">A favourite</p>}
          </div>
          <h1 id="dxa-title" className="dxa-title">
            {book.title}
          </h1>
          {book.subtitle && <p className="dxa-dek">{book.subtitle}</p>}
          {authors && <p className="dxa-by">by {authors}</p>}
        </header>

        <div className="dxa-body">
          <div className="dxa-figure">
            <HeroPlate book={book} />
          </div>
          <div className="dxa-main">
            <Facts book={book} now={now} />
            <FiledUnder topics={book.topics} />
            {hasReview(book) ? (
              <ReviewEntry book={book} />
            ) : (
              <p className="dxa-none">{reading ? "Still being read. No review has been published." : "No review of this book has been published."}</p>
            )}
            {/* Key ideas belong to the review, so a placeholder's stay on its own (labelled) page. */}
            {!isPlaceholderReview(book) && <IdeaNotes ideas={book.key_ideas} />}
            <AboutBook text={book.description} note="A plain summary of what the book covers, not a review." />
            <JournalNotes site={site} book={book} />
          </div>
        </div>

        {similar.length > 0 && (
          <section className="dx-section dxa-near" aria-labelledby="dxa-near">
            <DxHead id="dxa-near" title="Nearby on the shelf" note="Finished books that share a topic with this one." />
            <MiniWall books={similar} hrefFor={(b) => `/books/${b.slug}`} />
          </section>
        )}

        <Pager
          label="More from the shelf"
          prev={prev ? { to: `/books/${prev.slug}`, book: prev, dir: reading ? "Also reading" : "Newer" } : null}
          next={next ? { to: `/books/${next.slug}`, book: next, dir: reading ? "Also reading" : "Older" } : null}
        />
      </div>
    </article>
  );
}
