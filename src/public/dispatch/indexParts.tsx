// Shared pieces of the Dispatch index pages (library, reviews, the stack, journal, Ask, 404):
// a bold page head, a big counted number, an archive post and a link back.
import type { ReactNode } from "react";
import { TLink } from "../components/TLink";
import type { PublicBook } from "../types";
import { Kicker, Plate } from "./parts";

/** The head of an inside page: a highlighter label, a very large title, a short italic dek. */
export function PageHead({ kicker, title, dek, side, id }: { kicker: ReactNode; title: ReactNode; dek?: ReactNode; side?: ReactNode; id?: string }) {
  return (
    <header className={`dx-ix-head${side ? " dx-ix-head--side" : ""}`}>
      <div className="dx-ix-head__main">
        <Kicker className="dx-kicker--hi">{kicker}</Kicker>
        <h1 id={id} className="dx-ix-head__title">
          {title}
        </h1>
        {dek && <p className="dx-ix-head__dek">{dek}</p>}
      </div>
      {side && <div className="dx-ix-head__side">{side}</div>}
    </header>
  );
}

/** A number set very large with its label under it: "65 / books finished since 2023". */
export function BigCount({ n, label }: { n: number; label: string }) {
  return (
    <p className="dx-ix-count">
      <span className="dx-ix-count__n">{n}</span>
      <span className="dx-ix-count__l">{label}</span>
    </p>
  );
}

/** One post in a newsletter archive: date, headline, what it is on, a lede, a small cover. */
export function ArchivePost({
  to,
  date,
  dateTime,
  title,
  on,
  lede,
  meta,
  book,
  lead = false,
}: {
  to: string;
  date: string | null;
  dateTime?: string | null;
  title: string;
  on?: ReactNode;
  lede?: string | null;
  meta?: ReactNode;
  book?: PublicBook | null;
  lead?: boolean;
}) {
  return (
    <li className={`dx-post${lead ? " dx-post--lead" : ""}${book ? "" : " dx-post--bare"}`}>
      <TLink to={to} morph={Boolean(book)} className="dx-post__link">
        <span className="dx-post__date">{date && <time dateTime={dateTime ?? undefined}>{date}</time>}</span>
        <span className="dx-post__body">
          <span className="dx-post__title">{title}</span>
          {on && <span className="dx-post__on">{on}</span>}
          {lede && <span className="dx-post__lede">{lede}</span>}
          {meta && <span className="dx-post__meta">{meta}</span>}
        </span>
        {book && (
          <span className="dx-post__cover">
            <Plate book={book} className={lead ? "" : "dx-plate--s"} />
          </span>
        )}
      </TLink>
    </li>
  );
}

/** "← Journal": the way back up, in the letter's arrow style. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <TLink to={to} className="dx-ix-back">
      <span aria-hidden="true">←</span> <span className="dx-ix-back__text">{children}</span>
    </TLink>
  );
}
