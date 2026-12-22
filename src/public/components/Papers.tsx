// Reviews and scores as sheets of paper left on the table: every one a different size, colour and tilt.
import type { CSSProperties } from "react";
import { byline, formatDate, formatRating, hasReview, isPlaceholderReview, PLACEHOLDER_LABEL, reviewPath, shownRating } from "../lib/books";
import { chance } from "../table/pack";
import type { PublicBook } from "../types";
import { Cover } from "./Cover";
import { BookPicture, hasScene } from "./Scene";
import { TLink } from "./TLink";

export interface PaperTone {
  bg: string;
  ink?: string;
  /** Ruled or squared paper. */
  lines?: "ruled" | "grid";
}

export const PAPER_TONES: readonly PaperTone[] = [
  { bg: "#fff", lines: "ruled" },
  { bg: "#ffd0dc" },
  { bg: "#cfe6f1", lines: "grid" },
  { bg: "#231c12", ink: "#fff" },
  { bg: "#d3efca", lines: "ruled" },
  { bg: "#fff", lines: "grid" },
  { bg: "#f25c3b" },
  { bg: "#fff" },
  { bg: "#1f49c9", ink: "#fff" },
  { bg: "#fff3c4", lines: "ruled" },
];

/** Grey lines where a review will go. Only ever used for a review he has said is coming. */
export function ReviewLines({ count, seed }: { count: number; seed: string }) {
  return (
    <span className="ft-lines" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} style={{ width: `${i === count - 1 ? 46 : 88 + Math.round(chance(seed + i) * 12)}%` }} />
      ))}
    </span>
  );
}

/** A rating as a round sticker. Never drawn for a book without a public rating. */
export function Sticker({ book }: { book: PublicBook }) {
  const rating = shownRating(book);
  if (rating === null) return null;
  return (
    <span className="ft-sticker" style={{ transform: `rotate(${(chance(`${book.slug}s`) * 24 - 12).toFixed(0)}deg)` }}>
      <span className="nn-sr">Rated </span>
      {formatRating(rating)}
      <span className="nn-sr"> out of 10</span>
    </span>
  );
}

export type PaperKind = "picture" | "score" | "note";

interface PaperProps {
  book: PublicBook;
  kind: PaperKind;
  tone: PaperTone;
  className?: string;
  style?: CSSProperties;
  /** The large sheet that leads the home page's reviews. Mini Nithin lands on it. */
  lead?: boolean;
}

/**
 * One sheet. A written review shows his headline and opens the review; a review that is coming is
 * labelled as such; any other book shows only its score and opens the book.
 */
export function Paper({ book, kind, tone, className, style, lead = false }: PaperProps) {
  const placeholder = isPlaceholderReview(book);
  const written = hasReview(book) && !placeholder;
  const rating = shownRating(book);
  const authors = byline(book.authors);
  const finished = lead ? formatDate(book.finished_on) : book.finished_year ? String(book.finished_year) : null;
  const longest = Math.max(...book.title.split(/[\s,]+/).map((w) => w.length));
  // The title is as large as the sheet allows: its longest word sets the limit.
  const type = Math.min(lead ? 14 : kind === "note" ? 20 : 17, 150 / longest, 88 / Math.sqrt(book.title.length));
  const vars = { "--p": tone.bg, "--c": tone.ink, "--fs": `${type.toFixed(1)}cqw`, ...style } as CSSProperties;
  const scene = hasScene(book.slug);
  const showCover = kind !== "picture" || scene;
  const by = [authors, finished].filter(Boolean).join(", ");
  return (
    <TLink
      to={hasReview(book) ? reviewPath(book.slug) : `/books/${book.slug}`}
      morph
      className={`ft-paper ft-paper--${kind}${tone.lines ? ` ft-paper--${tone.lines}` : ""}${className ? ` ${className}` : ""}`}
      style={vars}
      data-mini-card={lead ? (placeholder ? "coming" : written ? "written" : "score") : undefined}
    >
      {kind === "picture" && (
        <span className="ft-paper__pic">
          <BookPicture book={book} />
        </span>
      )}
      <span className="ft-paper__in">
        {kind === "picture" && scene && (
          <span className="ft-paper__cover">
            <Cover book={book} decorative tilt={false} size={lead ? "L" : "M"} />
          </span>
        )}
        <span className="ft-paper__text">
          {kind === "score" && rating !== null && (
            <span className="ft-paper__score">
              <span className="nn-sr">Rated </span>
              {formatRating(rating)}
              <span className="nn-sr"> out of 10. </span>
            </span>
          )}
          <span className="ft-paper__title">{book.title}</span>
          {by && <span className="ft-paper__by">{by}</span>}
          {written && book.review_headline && <span className="ft-paper__headline">{book.review_headline}</span>}
          {written && <span className="ft-paper__go">Read the review</span>}
          {placeholder && <span className="ft-paper__status">{PLACEHOLDER_LABEL}</span>}
          {placeholder && <ReviewLines count={lead ? 4 : 3} seed={book.slug} />}
        </span>
        {kind !== "picture" && showCover && (
          <span className="ft-paper__cover">
            <Cover book={book} decorative tilt={false} />
          </span>
        )}
      </span>
      {kind !== "score" && <Sticker book={book} />}
    </TLink>
  );
}
