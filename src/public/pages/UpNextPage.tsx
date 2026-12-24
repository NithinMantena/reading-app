import { useParams } from "react-router-dom";
import { BackCrumb } from "../components/BackCrumb";
import { Arrow, LibraryLink, Topics } from "../components/Bits";
import { Cover } from "../components/Cover";
import { OwnerLink } from "../components/OwnerLink";
import { TLink } from "../components/TLink";
import { Wash } from "../components/Wash";
import { byline, findUpNext, formatDate, neighbours, paragraphs } from "../lib/books";
import { useTitle } from "../site";
import type { PublicSite, PublicUpNext } from "../types";
import NotFound from "./NotFound";

/** A lighter page for a book that is waiting its turn: no rating, no review, just what it is. */
export default function UpNextPage({ site }: { site: PublicSite }) {
  const { slug } = useParams();
  const book = findUpNext(site, slug);
  useTitle(book ? book.title : "Not on the shelf");
  if (!book) return <NotFound kind="book" />;

  const authors = byline(book.authors);
  const about = paragraphs(book.description);
  const added = formatDate(book.added_at, "month");
  const { prev, next } = neighbours(site.up_next, book.slug);
  const side = (b: PublicUpNext | null, dir: "newer" | "older") =>
    b ? (
      <TLink to={`/up-next/${b.slug}`} morph className={`nn-pager__link nn-pager__link--${dir}`}>
        <span className="nn-pager__cover">
          <Cover book={b} decorative tilt={false} />
        </span>
        <span className="nn-pager__text">
          <span className="nn-pager__dir">
            {dir === "newer" && <Arrow back />}
            No. {b.rank}
            {dir === "older" && <Arrow />}
          </span>
          <span className="nn-pager__title">{b.title}</span>
        </span>
      </TLink>
    ) : (
      <span />
    );

  return (
    <article className="nn-book" aria-labelledby="nn-book-title">
      <header className="nn-bookhero">
        <Wash book={book} className="nn-bookhero__wash" />
        <div className="nn-wrap nn-bookhero__in">
          <div className="nn-bookhero__cover" data-depth="">
            <Cover key={book.slug} book={book} size="L" eager hero />
          </div>
          <div className="nn-bookhero__text">
            <p className="nn-crumb">
              <BackCrumb site={site} fallback={{ to: "/up-next", label: "Up next" }} />
              <OwnerLink target={{ kind: "up-next", slug: book.slug }} />
            </p>
            <p className="nn-ondeck">
              <span className="nn-ondeck__num" aria-hidden="true">
                {book.rank}
              </span>
              <span>
                On deck<span className="nn-sr">, number {book.rank}</span>
                <span className="nn-ondeck__of" aria-hidden="true">
                  {" "}
                  · No. {book.rank} of {site.up_next.length}
                </span>
              </span>
            </p>
            <h1 id="nn-book-title" className="nn-bookhero__title">
              {book.title}
            </h1>
            {book.subtitle && <p className="nn-bookhero__subtitle">{book.subtitle}</p>}
            {authors && <p className="nn-bookhero__author">by {authors}</p>}
            {added && (
              <dl className="nn-facts">
                <div className="nn-facts__row">
                  <dt>On the list since</dt>
                  <dd>{added}</dd>
                </div>
              </dl>
            )}
            <Topics topics={book.topics} link={false} />
            <LibraryLink book={book} />
          </div>
        </div>
      </header>

      <div className="nn-wrap nn-book__body">
        {about.length > 0 && (
          <section className="nn-about" aria-labelledby="nn-about-title">
            <h2 id="nn-about-title" className="nn-about__label">
              About the book
            </h2>
            <div className="nn-prose nn-prose--small">
              {about.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            <p className="nn-about__note">A plain summary of what the book covers.</p>
          </section>
        )}
        <p className="nn-quietnote">Not read yet. It moves to the shelf once it is finished.</p>
      </div>

      <nav className="nn-pager nn-wrap" aria-label="More from the reading list">
        {side(prev, "newer")}
        {side(next, "older")}
      </nav>
    </article>
  );
}
