// The editorial pieces: loud cards for the books that earn emphasis, quiet rows and spines for
// the rest, and the "pulled off the shelf" entrance for new arrivals.
import type { CSSProperties, ReactNode } from "react";
import { byline, clip, featureTier, formatDate, hasWrittenReview, reviewPath, type FeatureTier } from "../lib/books";
import { hashString, paletteFromSeed } from "../lib/color";
import type { PublicBook } from "../types";
import { Arrow, NewMark } from "./Bits";
import { Cover, type CoverBook } from "./Cover";
import { RatingMark, RatingPips } from "./Rating";
import { Reveal } from "./Reveal";
import { TLink } from "./TLink";

const TIER_LABEL: Record<Exclude<FeatureTier, null>, string> = {
  reviewed: "Review",
  favorite: "Favourite",
  top: "Rated highly",
};

/** The small flag that says why a book is emphasised. */
export function TierFlag({ book }: { book: PublicBook }) {
  const tier = featureTier(book);
  if (!tier) return null;
  return <span className={`nn-flag nn-flag--${tier}`}>{TIER_LABEL[tier]}</span>;
}

/**
 * The book's factual summary, always under its own neutral label and set in the plain sans face,
 * so it can never be mistaken for the owner's opinion.
 */
export function AboutBlurb({ text, max, className }: { text: string | null | undefined; max: number; className?: string }) {
  const short = clip(text, max);
  if (!short) return null;
  return (
    <span className={`nn-blurb${className ? ` ${className}` : ""}`}>
      <span className="nn-blurb__label">About the book</span>
      <span className="nn-blurb__text">{short}</span>
    </span>
  );
}

/**
 * A cover that is pulled off a shelf: it starts edge-on between two neighbouring spines, slides
 * forward and turns to face the reader. Used for new arrivals. The spines are decoration.
 */
export function ShelfPull({ book, children }: { book: CoverBook; children?: ReactNode }) {
  const pal = paletteFromSeed(book.title);
  const spine = (offset: number, cls: string) => (
    <span className={`nn-pull__spine ${cls}`} style={{ "--sp-h": (pal.h + offset) % 360, "--sp-s": `${Math.max(18, pal.s - 12)}%` } as CSSProperties} />
  );
  return (
    <span className="nn-pull">
      <span className="nn-pull__shelf" aria-hidden="true">
        {spine(40, "nn-pull__spine--a")}
        {spine(200, "nn-pull__spine--b")}
        {spine(310, "nn-pull__spine--c")}
        {spine(120, "nn-pull__spine--d")}
        <span className="nn-pull__board" />
      </span>
      <span className="nn-pull__book">
        <Cover book={book} decorative />
      </span>
      {children}
    </span>
  );
}

interface FeatureCardProps {
  book: PublicBook;
  /** The big one: cover beside the text, with the summary. */
  large?: boolean;
  arrival?: boolean;
  /** A small resting rotation in degrees, so the cards do not sit on a ruler. */
  lean?: number;
  /** Sit the card on the book's own colour world (tint and motif from its cover). */
  world?: { style: CSSProperties; motif: number } | null;
  /** The feature panel: the one book of a band given the whole width and a backdrop of its own. */
  panel?: boolean;
}

/** An emphasised book: large cover, title, why it is here, rating. The whole card is one link. */
export function FeatureCard({ book, large = false, arrival = false, lean = 0, world = null, panel = false }: FeatureCardProps) {
  const authors = byline(book.authors);
  // A placeholder review is not his review yet: such a card opens the book, like any other.
  const reviewed = hasWrittenReview(book);
  const finished = formatDate(book.finished_on, "month") ?? (book.finished_year ? String(book.finished_year) : null);
  return (
    <Reveal as="li" className={`nn-feature${large ? " nn-feature--large" : ""}${arrival ? " is-arrival" : ""}${world ? ` nn-feature--world nn-world--m${world.motif}` : ""}${panel ? " nn-feature--panel nn-deep" : ""}`} style={{ ...world?.style, "--lean": `${lean}deg` } as CSSProperties}>
      {/* The card's promise is "Read the review", so a reviewed book opens on its review page. */}
      <TLink to={reviewed ? reviewPath(book.slug) : `/books/${book.slug}`} morph className="nn-feature__link">
        <span className="nn-feature__cover" data-depth="">
          {arrival ? (
            <ShelfPull book={book}>
              <NewMark className="nn-feature__new" />
            </ShelfPull>
          ) : (
            <Cover book={book} decorative size={large ? "L" : "M"} />
          )}
        </span>
        <span className="nn-feature__text">
          <span className="nn-feature__flags">
            <TierFlag book={book} />
            {finished && <span className="nn-feature__when">Finished {finished}</span>}
          </span>
          <span className="nn-feature__title">{book.title}</span>
          {authors && <span className="nn-feature__author">{authors}</span>}
          {reviewed && book.review_headline && <span className="nn-feature__headline">{book.review_headline}</span>}
          {large && !reviewed && <AboutBlurb text={book.description} max={200} />}
          <span className="nn-feature__foot">
            {book.rating !== null && <RatingPips value={book.rating} />}
            <span className="nn-feature__go">
              {reviewed ? "Read the review" : "Open"}
              <Arrow />
            </span>
          </span>
        </span>
      </TLink>
    </Reveal>
  );
}

/** A quiet book: one line in a running list. Small cover, title, author, date, rating. */
export function BookRow({ book, arrival = false, showTopics = false, reveal = true }: { book: PublicBook; arrival?: boolean; showTopics?: boolean; reveal?: boolean }) {
  const authors = byline(book.authors);
  const date = formatDate(book.finished_on, "short") ?? (book.finished_year ? String(book.finished_year) : null);
  const inner = (
    <TLink to={`/books/${book.slug}`} morph className="nn-row__link">
      <span className="nn-row__cover">
        <Cover book={book} decorative tilt={false} />
      </span>
      <span className="nn-row__main">
        <span className="nn-row__title">
          {book.title}
          {arrival && <span className="nn-row__new">New</span>}
        </span>
        {authors && <span className="nn-row__author">{authors}</span>}
        {showTopics && book.topics.length > 0 && <span className="nn-row__topics">{book.topics.slice(0, 3).join(" · ")}</span>}
      </span>
      <span className="nn-row__side">
        {book.rating !== null && <RatingMark value={book.rating} />}
        {date && <span className="nn-row__date">{date}</span>}
      </span>
    </TLink>
  );
  return reveal ? (
    <Reveal as="li" className="nn-row">
      {inner}
    </Reveal>
  ) : (
    <li className="nn-row">{inner}</li>
  );
}

/**
 * The quietest form: books as spines on a shelf, each a link. Width, height and colour come from
 * the title, so the shelf looks like a real, uneven row and never changes between visits.
 */
/**
 * A row of spines on a shelf board. `holder`, when given, is drawn beside the last book, which then
 * keeps room to its right (Mini Nithin holds it up; see mini/ShelfSpot.tsx).
 */
export function Spines({ books, label, holder }: { books: readonly PublicBook[]; label: string; holder?: ReactNode }) {
  if (!books.length) return null;
  return (
    <div className={holder ? "nn-spines nn-spines--held" : "nn-spines"}>
      <ul className="nn-spines__row" aria-label={label}>
        {books.map((b, i) => {
          const pal = paletteFromSeed(b.title);
          const h = hashString(b.slug);
          const style = {
            "--sp-h": pal.h,
            "--sp-s": `${pal.s}%`,
            "--sp-w": `${34 + (h % 5) * 4}px`,
            "--sp-t": `${(h >> 3) % 4}`,
            "--sp-l": `${24 + ((h >> 5) % 3) * 6}%`,
            "--i": Math.min(i, 24),
          } as CSSProperties;
          return (
            <li key={b.slug} className="nn-spine" style={style}>
              <TLink to={`/books/${b.slug}`} className="nn-spine__link" title={byline(b.authors) ? `${b.title}, by ${byline(b.authors)}` : b.title}>
                <span className="nn-spine__title">{b.title}</span>
                {b.rating !== null && (
                  <span className="nn-spine__rating">
                    <span className="nn-sr">, rated </span>
                    {Number.isInteger(b.rating) ? b.rating : b.rating.toFixed(1)}
                    <span className="nn-sr"> out of 10</span>
                  </span>
                )}
              </TLink>
              {holder && i === books.length - 1 && (
                <span className="nn-spine__holder" aria-hidden="true">
                  {holder}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <span className="nn-spines__board" aria-hidden="true" />
    </div>
  );
}
