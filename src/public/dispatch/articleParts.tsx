// Pieces shared by the Dispatch article pages: a book's page, its review and an up-next book.
// The page furniture of a reading letter: a crumb back, the hero cover as a print block, "filed
// under" topics, the plain "About the book" standfirst, key ideas as numbered notes, and the
// previous / next links at the foot of a post.
import type { ReactNode } from "react";
import { Cover } from "../components/Cover";
import { OwnerLink } from "../components/OwnerLink";
import { TLink } from "../components/TLink";
import { byline, isFeatured, paragraphs } from "../lib/books";
import type { DeskTarget } from "../lib/owner";
import type { PublicBook, PublicSite, PublicUpNext } from "../types";
import { Plate, Score } from "./parts";
import "./dispatch-article.css";

/**
 * The page's main cover in its ink frame. Unlike Plate it carries the image's own alt text and
 * marks itself as the landing spot for the open-the-book transition.
 */
export function HeroPlate({ book, className = "" }: { book: PublicBook | PublicUpNext; className?: string }) {
  return (
    <span className={`dx-plate dxa-hero ${className}`}>
      <Cover key={book.slug} book={book as PublicBook} size="L" eager hero tilt={false} />
    </span>
  );
}

/** The way back to where the page sits, with the owner's own edit link beside it. */
export function Crumb({ to, label, owner, extra }: { to: string; label: string; owner: DeskTarget; extra?: { to: string; label: string } }) {
  return (
    <nav className="dxa-crumb" aria-label="Breadcrumb">
      <TLink to={to} className="dxa-crumb__back">
        <span aria-hidden="true">←</span> <span className="dxa-crumb__label">{label}</span>
      </TLink>
      {extra && (
        <TLink to={extra.to} className="dxa-crumb__also">
          {extra.label}
        </TLink>
      )}
      <OwnerLink target={owner} />
    </nav>
  );
}

/** Topics as a newspaper's "Filed under" line; each one opens the library filtered by it. */
export function FiledUnder({ topics, link = true, className = "" }: { topics: readonly string[]; link?: boolean; className?: string }) {
  if (!topics.length) return null;
  return (
    <p className={`dxa-filed ${className}`}>
      <span className="dxa-filed__label">Filed under</span>{" "}
      <span className="dxa-filed__list">
        {topics.map((t, i) => (
          <span key={t} className="dxa-filed__item">
            {link ? (
              <TLink to={`/books?topic=${encodeURIComponent(t)}`} className="dxa-filed__link">
                {t}
              </TLink>
            ) : (
              <span className="dxa-filed__plain">{t}</span>
            )}
            {i < topics.length - 1 && (
              <span className="dxa-filed__sep" aria-hidden="true">
                {" "}
                /{" "}
              </span>
            )}
          </span>
        ))}
      </span>
    </p>
  );
}

/** A link back: the arrow first, then the underlined words. */
export function BackLink({ to, children, className = "" }: { to: string; children: ReactNode; className?: string }) {
  return (
    <TLink to={to} className={`dxa-backlink ${className}`}>
      <span aria-hidden="true">←</span> <span className="dxa-backlink__words">{children}</span>
    </TLink>
  );
}

/** A small label in the letter's sans, with the highlighter square before it. */
export function Label({ id, children, as: Tag = "h2" }: { id?: string; children: ReactNode; as?: "h2" | "h3" | "p" }) {
  return (
    <Tag id={id} className="dxa-label">
      {children}
    </Tag>
  );
}

/**
 * The book's plain description, set as a standfirst under a neutral label and followed by a note
 * that it is a summary, so it can never be read as his view of the book.
 */
export function AboutBook({ text, note, id = "dxa-about" }: { text: string | null | undefined; note: string; id?: string }) {
  const paras = paragraphs(text);
  if (!paras.length) return null;
  return (
    <section className="dxa-about" aria-labelledby={id}>
      <Label id={id}>About the book</Label>
      <div className="dxa-about__text">
        {paras.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      <p className="dxa-about__note">{note}</p>
    </section>
  );
}

/** Key ideas as numbered notes: the numbers hang in the margin in cobalt. */
export function IdeaNotes({ ideas, id = "dxa-ideas", title = "Key ideas", className = "" }: { ideas: readonly string[]; id?: string; title?: string; className?: string }) {
  if (!ideas.length) return null;
  return (
    <section className={`dxa-ideas ${className}`} aria-labelledby={id}>
      <Label id={id}>{title}</Label>
      <ol className="dxa-ideas__list">
        {ideas.map((idea, i) => (
          <li key={i} className="dxa-ideas__item">
            <span className="dxa-ideas__n" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span className="dxa-ideas__text">{idea}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

interface PagerSide {
  to: string;
  book: PublicBook | PublicUpNext;
  dir: string;
}

/** The previous and next post: a small plate, which way it goes, and the title. */
export function Pager({ label, prev, next }: { label: string; prev: PagerSide | null; next: PagerSide | null }) {
  if (!prev && !next) return null;
  const side = (s: PagerSide | null, way: "prev" | "next") =>
    s ? (
      <TLink to={s.to} morph rel={way} className={`dxa-pager__link dxa-pager__link--${way}`}>
        <Plate book={s.book} size="M" className="dx-plate--s dxa-pager__plate" />
        <span className="dxa-pager__text">
          <span className="dxa-pager__dir">
            {way === "prev" && <span aria-hidden="true">← </span>}
            {s.dir}
            {way === "next" && <span aria-hidden="true"> →</span>}
          </span>
          <span className="dxa-pager__title">{s.book.title}</span>
          {s.book.authors.length > 0 && <span className="dxa-pager__by">{byline(s.book.authors)}</span>}
        </span>
      </TLink>
    ) : (
      <span className="dxa-pager__gap" />
    );
  return (
    <nav className="dxa-pager" aria-label={label}>
      {side(prev, "prev")}
      {side(next, "next")}
    </nav>
  );
}

/** Other finished books that share a topic with this one, emphasised books first. */
export function nearbyBooks(site: PublicSite, book: PublicBook, max = 4): PublicBook[] {
  if (!book.topics.length) return [];
  const mine = new Set(book.topics);
  return site.finished
    .filter((b) => b.slug !== book.slug)
    .map((b, i) => ({ b, i, shared: b.topics.filter((t) => mine.has(t)).length }))
    .filter((x) => x.shared > 0)
    .sort((x, y) => y.shared - x.shared || Number(isFeatured(y.b)) - Number(isFeatured(x.b)) || x.i - y.i)
    .slice(0, max)
    .map((x) => x.b);
}

/** A row of small plates: title, author and score under each. */
export function MiniWall({ books, hrefFor }: { books: readonly PublicBook[]; hrefFor: (b: PublicBook) => string }) {
  return (
    <ul className="dxa-wall">
      {books.map((b) => (
        <li key={b.slug}>
          <TLink to={hrefFor(b)} morph className="dxa-wall__item">
            <Plate book={b} size="M" />
            <span className="dxa-wall__name">{b.title}</span>
            <span className="dxa-wall__by">{byline(b.authors)}</span>
            {b.rating !== null && <Score value={b.rating} size="s" />}
          </TLink>
        </li>
      ))}
    </ul>
  );
}

/** The person behind the letter, from the site's name: "Nithin's Nightstand" gives "Nithin". */
export function writerName(site: Pick<PublicSite, "profile">): string {
  const name = site.profile.name?.trim() || "Nithin's Nightstand";
  const m = /^(.+?)[’']s\b/.exec(name);
  return m ? m[1] : name;
}
