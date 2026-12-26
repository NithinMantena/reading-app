import { useParams } from "react-router-dom";
import { Arrow } from "../components/Bits";
import { Cover } from "../components/Cover";
import { OwnerLink } from "../components/OwnerLink";
import { JournalCard } from "../components/JournalCard";
import { Reveal } from "../components/Reveal";
import { TLink } from "../components/TLink";
import { bookPath, byline, findBook, formatDate, neighbours, paragraphs } from "../lib/books";
import { useTitle } from "../site";
import type { PublicSite } from "../types";
import NotFound from "./NotFound";

export function JournalList({ site }: { site: PublicSite }) {
  useTitle("Journal");
  const count = site.journal.length;
  return (
    <div className="nn-wrap nn-journal">
      <header className="nn-pagehead">
        <p className="nn-eyebrow">Journal</p>
        <h1 className="nn-h1">Notes along the way</h1>
        <p className="nn-pagehead__lede">{count > 0 ? "Short notes, newest first." : "No notes have been published yet. When one is, it will appear here."}</p>
      </header>
      {count > 0 && (
        <ul className="nn-notes nn-notes--list">
          {site.journal.map((e) => (
            <JournalCard key={e.slug} entry={e} book={findBook(site, e.book_slug)} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function JournalEntryPage({ site }: { site: PublicSite }) {
  const { slug } = useParams();
  const entry = site.journal.find((e) => e.slug === slug);
  useTitle(entry ? entry.title : "Note not found");
  if (!entry) return <NotFound kind="note" />;

  const book = findBook(site, entry.book_slug);
  const body = paragraphs(entry.body);
  const { prev, next } = neighbours(site.journal, entry.slug);

  return (
    <div className="nn-wrap nn-entry">
      <p className="nn-crumb">
        <TLink to="/journal">
          <Arrow back />
          Journal
        </TLink>
        <OwnerLink target={{ kind: "journal", slug: entry.slug }} />
      </p>
      <Reveal as="article" kind="unfold" className="nn-sheet" aria-labelledby="nn-entry-title">
        <p className="nn-sheet__date">
          <time dateTime={entry.published_at}>{formatDate(entry.published_at)}</time>
        </p>
        <h1 id="nn-entry-title" className="nn-sheet__title">
          {entry.title}
        </h1>
        <div className="nn-prose">
          {body.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        {book && (
          <aside className="nn-sheet__book" aria-label="The book this note is about">
            <TLink to={bookPath(book)} morph className="nn-bookchip nn-bookchip--wide">
              <span className="nn-bookchip__cover">
                <Cover book={book} decorative />
              </span>
              <span className="nn-bookchip__text">
                <span className="nn-bookchip__label">About</span>
                <span className="nn-bookchip__title">{book.title}</span>
                {book.authors.length > 0 && <span className="nn-bookchip__author">{byline(book.authors)}</span>}
              </span>
              <Arrow />
            </TLink>
          </aside>
        )}
      </Reveal>
      {(prev || next) && (
        <nav className="nn-entry__pager" aria-label="More notes">
          {prev ? (
            <TLink to={`/journal/${prev.slug}`} className="nn-entry__step" rel="prev">
              <span className="nn-pager__dir">
                <Arrow back />
                Newer
              </span>
              <span className="nn-entry__step-title">{prev.title}</span>
            </TLink>
          ) : (
            <span />
          )}
          {next ? (
            <TLink to={`/journal/${next.slug}`} className="nn-entry__step nn-entry__step--older" rel="next">
              <span className="nn-pager__dir">
                Older
                <Arrow />
              </span>
              <span className="nn-entry__step-title">{next.title}</span>
            </TLink>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
