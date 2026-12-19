// /reviews as a newsletter's archive: the reviews he has written, newest first, as posts; then
// the review pages that still carry labelled placeholder text, under a heading of their own and
// clearly marked as not yet written, so a stand-in is never presented as a review.
import { useMemo } from "react";
import { TLink } from "../components/TLink";
import { byline, clip, formatDate, readingMinutes, reviewPath, reviewsInProgress, writtenReviews } from "../lib/books";
import { useTitle } from "../site";
import type { PublicBook, PublicSite } from "../types";
import { ArchivePost, BigCount, PageHead } from "./indexParts";
import { ArrowLink, DxHead, Kicker, Plate, Score } from "./parts";
import "./dispatch-index.css";

export default function DxReviews({ site }: { site: PublicSite }) {
  useTitle("Reviews");
  const posts = useMemo(() => writtenReviews(site), [site]);
  const coming = useMemo(() => reviewsInProgress(site), [site]);
  const best = site.finished.some((b) => b.rating !== null && b.rating >= 9);
  return (
    <div className="dx-wrap dx-arch">
      <PageHead
        kicker="The letters"
        title="Reviews"
        dek="Longer pieces on the books that stayed with me, each on a page of its own. Every word of them is mine."
        side={posts.length > 0 ? <BigCount n={posts.length} label={posts.length === 1 ? "review so far" : "reviews so far"} /> : undefined}
      />

      {posts.length > 0 ? (
        <>
          <ol className="dx-arch__list" aria-label="Reviews, newest first">
            {posts.map((b, i) => (
              <ArchivePost
                key={b.slug}
                lead={i === 0}
                to={reviewPath(b.slug)}
                date={formatDate(b.review_published_at, "short")}
                dateTime={b.review_published_at}
                title={b.review_headline || b.title}
                on={
                  <>
                    On <i>{b.title}</i>
                    {b.authors.length > 0 && ` by ${byline(b.authors)}`}
                  </>
                }
                lede={clip(b.review, i === 0 ? 300 : 170)}
                meta={
                  <>
                    <span>{readingMinutes(b.review)} min read</span>
                    {b.status === "reading" && <span>Written while reading</span>}
                    {b.status === "finished" && b.rating !== null && <Score value={b.rating} size="s" />}
                  </>
                }
                book={b}
              />
            ))}
          </ol>
          {coming.length > 0 && <OnTheWay books={coming} />}
          <aside className="dx-section dx-arch__more" aria-label="More on the shelf">
            <p className="dx-arch__more-text">More reviews are added as books are finished.</p>
            <p className="dx-ix-links">
              {best && <ArrowLink to="/books?rating=9">The highest-rated books</ArrowLink>}
              <ArrowLink to="/books">Every book</ArrowLink>
            </p>
          </aside>
        </>
      ) : (
        // Nothing written yet: the first issue, forthcoming, set beside what is on the way.
        <div className={`dx-arch__spread${coming.length ? "" : " dx-arch__spread--one"}`}>
          <section className="dx-arch__blank" aria-labelledby="dx-arch-first">
            <p className="dx-arch__no" aria-hidden="true">
              <span>No.</span>1
            </p>
            <div className="dx-arch__blank-text">
              <Kicker className="dx-kicker--hi">Forthcoming</Kicker>
              <h2 id="dx-arch-first" className="dx-arch__blank-title">
                The first review is still on the desk.
              </h2>
              <p className="dx-arch__blank-note">When it's finished it will lead this page. Until then, every book I've read has a page in the library, and the best of them carry a score.</p>
              <p className="dx-ix-links">
                {best && <ArrowLink to="/books?rating=9">The highest-rated books</ArrowLink>}
                <ArrowLink to="/books">The whole library</ArrowLink>
              </p>
            </div>
          </section>
          {coming.length > 0 && <OnTheWay books={coming} side />}
        </div>
      )}
    </div>
  );
}

/** Review pages that exist but still hold placeholder text, under a heading of their own. */
function OnTheWay({ books, side = false }: { books: PublicBook[]; side?: boolean }) {
  return (
    <section className={side ? "dx-arch__soon dx-arch__soon--side" : "dx-section dx-arch__soon"} aria-labelledby="dx-arch-soon">
      <DxHead
        id="dx-arch-soon"
        title={books.length === 1 ? "A review on the way" : "Reviews on the way"}
        note={books.length === 1 ? "Its page is ready; the review itself is still to be written." : "Their pages are ready; the reviews themselves are still to be written."}
      />
      <ul className={`dx-arch__drafts${side ? "" : " dx-arch__drafts--wide"}`}>
        {books.map((b) => (
          <Draft key={b.slug} book={b} />
        ))}
      </ul>
    </section>
  );
}

/** A review page that exists but holds placeholder text: shown as the book, stamped "not yet written". */
function Draft({ book }: { book: PublicBook }) {
  const authors = byline(book.authors);
  const finished = formatDate(book.finished_on) ?? (book.finished_year ? String(book.finished_year) : null);
  return (
    <li>
      <TLink to={reviewPath(book.slug)} morph className="dx-draft">
        <Plate book={book} className="dx-plate--s" />
        <span className="dx-draft__body">
          <span className="dx-draft__stamp">Not yet written</span>
          <span className="dx-draft__title">{book.title}</span>
          <span className="dx-draft__by">
            {authors && `by ${authors}`}
            {book.status === "reading" ? " · reading now" : finished ? ` · finished ${finished}` : ""}
          </span>
          {book.description && <span className="dx-draft__about">{clip(book.description, 150)}</span>}
          <span className="dx-draft__foot">
            {book.status === "finished" && book.rating !== null && <Score value={book.rating} size="s" />}
            <span className="dx-draft__go">
              <span>See the review page</span> <span aria-hidden="true">→</span>
            </span>
          </span>
        </span>
      </TLink>
    </li>
  );
}
