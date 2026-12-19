// Shared pieces of the Dispatch design: the public site set as a reading letter.
import type { ReactNode } from "react";
import { Cover } from "../components/Cover";
import { TLink } from "../components/TLink";
import { formatRating } from "../lib/books";
import type { PublicBook, PublicUpNext } from "../types";

/** Today in the letter's own style: "Friday, 19 December 2026". */
export function dateline(now: number): string {
  return new Date(now).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** Two digits for list numbers: 01, 02 … 10. */
export function two(n: number): string {
  return String(n).padStart(2, "0");
}

/** A small label above a headline. */
export function Kicker({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`dx-kicker ${className}`}>{children}</p>;
}

/** A section's heading row: a title on the left, an optional link on the right, a rule under both. */
export function DxHead({ id, title, note, more }: { id: string; title: string; note?: string; more?: { to: string; label: string } }) {
  return (
    <header className="dx-head">
      <div>
        <h2 id={id} className="dx-head__title">
          {title}
        </h2>
        {note && <p className="dx-head__note">{note}</p>}
      </div>
      {more && (
        <TLink to={more.to} className="dx-more">
          {more.label} <span aria-hidden="true">→</span>
        </TLink>
      )}
    </header>
  );
}

/** The score, swiped with a highlighter: "9/10". */
export function Score({ value, size = "m" }: { value: number; size?: "s" | "m" | "l" }) {
  return (
    <span className={`dx-score dx-score--${size}`}>
      <span className="dx-sr">Rated {formatRating(value)} out of 10</span>
      <span className="dx-score__n" aria-hidden="true">
        {formatRating(value)}
      </span>
      <span className="dx-score__of" aria-hidden="true">
        /10
      </span>
    </span>
  );
}

/** A cover in a hard ink frame with an offset shadow, like a print block. */
export function Plate({ book, size = "M", eager = false, className = "" }: { book: PublicBook | PublicUpNext; size?: "M" | "L"; eager?: boolean; className?: string }) {
  return (
    <span className={`dx-plate ${className}`}>
      <Cover book={book as PublicBook} size={size} eager={eager} decorative tilt={false} />
    </span>
  );
}

/** A plain arrow link in the letter's style: underlined words, an arrow after. */
export function ArrowLink({ to, children, className = "" }: { to: string; children: ReactNode; className?: string }) {
  return (
    <TLink to={to} className={`dx-arrow ${className}`}>
      <span>{children}</span> <span aria-hidden="true">→</span>
    </TLink>
  );
}
