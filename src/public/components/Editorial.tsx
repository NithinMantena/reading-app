// The editorial pieces: the flag on a book that earns emphasis, and quiet rows and spines for the rest.
import type { CSSProperties, ReactNode } from "react";
import { byline, featureTier, formatDate, type FeatureTier } from "../lib/books";
import { hashString, paletteFromSeed } from "../lib/color";
import type { PublicBook } from "../types";
import { Cover } from "./Cover";
import { RatingMark } from "./Rating";
import { Reveal } from "./Reveal";
import { TLink } from "./TLink";

const TIER_LABEL: Record<Exclude<FeatureTier, null>, string> = {
  reviewed: "Review",
  favorite: "Favorite",
  top: "Rated highly",
};

/** The small flag that says why a book is emphasised. */
export function TierFlag({ book }: { book: PublicBook }) {
  const tier = featureTier(book);
  if (!tier) return null;
  return <span className={`nn-flag nn-flag--${tier}`}>{TIER_LABEL[tier]}</span>;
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
 * The quietest form: books as spines on a shelf board, each a link. Width, height and colour come
 * from the title, so the shelf looks like a real, uneven row and never changes between visits.
 * `holder`, when given, is drawn beside the last book, which then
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
