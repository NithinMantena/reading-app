// The journal: short notes as a newsletter archive, and each note set as an article (Newsreader,
// a drop cap, the book it is about as a card underneath, newer and older notes at the foot).
import { useParams } from "react-router-dom";
import { OwnerLink } from "../components/OwnerLink";
import { TLink } from "../components/TLink";
import { byline, findBook, formatDate, neighbours, paragraphs, readingMinutes } from "../lib/books";
import { useTitle } from "../site";
import type { PublicSite } from "../types";
import NotFound from "./DxNotFound";
import { ArchivePost, BackLink, PageHead } from "./indexParts";
import { ArrowLink, Plate, Score } from "./parts";
import "./dispatch-index.css";

export function JournalList({ site }: { site: PublicSite }) {
  useTitle("Journal");
  const entries = site.journal;
  return (
    <div className="dx-wrap dx-jn">
      <PageHead kicker="Journal" title="Notes along the way" dek={entries.length > 0 ? "Shorter thoughts on what I'm reading, newest first." : undefined} />
      {entries.length > 0 ? (
        <ol className="dx-arch__list" aria-label="Notes, newest first">
          {entries.map((e, i) => {
            const book = findBook(site, e.book_slug);
            return (
              <ArchivePost
                key={e.slug}
                lead={i === 0}
                to={`/journal/${e.slug}`}
                date={formatDate(e.published_at, "short")}
                dateTime={e.published_at}
                title={e.title}
                on={
                  book ? (
                    <>
                      On <i>{book.title}</i>
                      {book.authors.length > 0 && ` by ${byline(book.authors)}`}
                    </>
                  ) : undefined
                }
                lede={e.excerpt}
                meta={<span>{readingMinutes(e.body)} min read</span>}
                book={book}
              />
            );
          })}
        </ol>
      ) : (
        <section className="dx-jn__blank" aria-labelledby="dx-jn-blank">
          <div className="dx-jn__paper">
            <h2 id="dx-jn-blank" className="dx-jn__hand">
              Nothing in the notebook yet.
            </h2>
            <p className="dx-jn__line">Shorter thoughts on what I'm reading will be filed here as they're written, newest first.</p>
          </div>
          <p className="dx-ix-links">
            <ArrowLink to="/books">Browse the library</ArrowLink>
            <ArrowLink to="/up-next">See what's up next</ArrowLink>
          </p>
        </section>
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
  const authors = book ? byline(book.authors) : "";
  const body = paragraphs(entry.body);
  const { prev, next } = neighbours(site.journal, entry.slug);

  return (
    <article className="dx-wrap dx-jn-entry" aria-labelledby="dx-jn-title">
      <p className="dx-jn-entry__crumbs">
        <BackLink to="/journal">Journal</BackLink>
        <OwnerLink target={{ kind: "journal", slug: entry.slug }} />
      </p>
      <header className="dx-jn-entry__head">
        <p className="dx-jn-entry__meta">
          <span className="dx-kicker dx-kicker--hi">From the journal</span>
          <span>
            <time dateTime={entry.published_at}>{formatDate(entry.published_at)}</time> · {readingMinutes(entry.body)} min read
          </span>
        </p>
        <h1 id="dx-jn-title" className="dx-jn-entry__title">
          {entry.title}
        </h1>
        {book && (
          <p className="dx-jn-entry__on">
            On <i>{book.title}</i>
            {authors && ` by ${authors}`}
          </p>
        )}
      </header>
      <div className="dx-jn-entry__body">
        {body.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      {book && (
        <aside className="dx-jn-entry__book" aria-label="The book this note is about">
          <TLink to={`/books/${book.slug}`} morph className="dx-jn-card">
            <Plate book={book} className="dx-plate--s" />
            <span className="dx-jn-card__text">
              <span className="dx-jn-card__label">{book.status === "reading" ? "Reading now" : "The book"}</span>
              <span className="dx-jn-card__title">{book.title}</span>
              {authors && <span className="dx-jn-card__by">{authors}</span>}
              {book.status === "finished" && book.rating !== null && <Score value={book.rating} size="s" />}
            </span>
            <span className="dx-jn-card__go" aria-hidden="true">
              →
            </span>
          </TLink>
        </aside>
      )}
      {(prev || next) && (
        <nav className="dx-jn-pager" aria-label="More notes">
          {prev ? (
            <TLink to={`/journal/${prev.slug}`} className="dx-jn-pager__link" rel="prev">
              <span className="dx-jn-pager__dir">
                <span aria-hidden="true">← </span>Newer
              </span>
              <span className="dx-jn-pager__title">{prev.title}</span>
            </TLink>
          ) : (
            <span />
          )}
          {next ? (
            <TLink to={`/journal/${next.slug}`} className="dx-jn-pager__link dx-jn-pager__link--older" rel="next">
              <span className="dx-jn-pager__dir">
                Older<span aria-hidden="true"> →</span>
              </span>
              <span className="dx-jn-pager__title">{next.title}</span>
            </TLink>
          ) : (
            <span />
          )}
        </nav>
      )}
    </article>
  );
}
