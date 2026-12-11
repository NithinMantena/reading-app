import type { CSSProperties } from "react";
import { byline } from "../lib/books";
import { paletteFromSeed } from "../lib/color";
import { NewMark } from "./Bits";
import { Cover, type CoverBook } from "./Cover";
import { TLink } from "./TLink";

interface Book3DProps {
  book: CoverBook;
  to: string;
  /** A new arrival for this visitor: wears the hand-circled "New". */
  isNew?: boolean;
  /** Play the arrival: the book lands, its cover swings open from the spine and settles ajar. */
  arriving?: boolean;
  /** Short line stamped on the title page, such as "Finished 8 Dec 2026". */
  stamp?: string | null;
}

/**
 * A real, thick book built from CSS 3D planes: cover (front and endpaper side), page block with
 * fore-edge and top edge, back board and a soft ground shadow. Hover or focus opens the cover a
 * little further to show the title page. On arrival the book lands, the cover swings open and two
 * loose pages turn before it settles.
 */
export function Book3D({ book, to, isNew = false, arriving = false, stamp }: Book3DProps) {
  const authors = byline(book.authors);
  const pal = paletteFromSeed(book.title);
  return (
    <div className={`nn-arrival${arriving ? " is-arriving" : ""}`} style={{ "--ph-h": pal.h, "--ph-s": `${pal.s}%` } as CSSProperties}>
      {isNew && <NewMark className="nn-arrival__new" />}
      <TLink to={to} morph className="nn-arrival__link" aria-label={`Open ${book.title}`}>
        <span className="nn-book3d">
          <span className="nn-book3d__shadow" aria-hidden="true" />
          <span className="nn-book3d__back" aria-hidden="true" />
          <span className="nn-book3d__spine" aria-hidden="true" />
          <span className="nn-book3d__pages" aria-hidden="true">
            <span className="nn-book3d__top" />
            <span className="nn-book3d__fore" />
            <span className="nn-book3d__leaf">
              <span className="nn-book3d__leaf-title">{book.title}</span>
              {authors && <span className="nn-book3d__leaf-author">{authors}</span>}
              {stamp && <span className="nn-book3d__stamp">{stamp}</span>}
            </span>
            <span className="nn-book3d__flip nn-book3d__flip--a" />
            <span className="nn-book3d__flip nn-book3d__flip--b" />
          </span>
          <span className="nn-book3d__cover">
            <span className="nn-book3d__inside" aria-hidden="true" />
            <span className="nn-book3d__front">
              <Cover book={book} size="L" eager tilt={false} decorative />
            </span>
          </span>
        </span>
      </TLink>
    </div>
  );
}
