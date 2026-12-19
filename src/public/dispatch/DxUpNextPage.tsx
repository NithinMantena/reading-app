// One book in the stack (/up-next/:slug), in the Dispatch design: the front page's cobalt block
// carried over as the head of the page, with the book's place in the stack as a giant yellow
// numeral, then the plain description and the books either side of it in the stack. No score and
// no review: it hasn't been read yet.
import { useParams } from "react-router-dom";
import { byline, findUpNext, formatDate, neighbours } from "../lib/books";
import { useTitle } from "../site";
import type { PublicSite } from "../types";
import { AboutBook, Crumb, FiledUnder, HeroPlate, Pager } from "./articleParts";
import NotFound from "./DxNotFound";
import { ArrowLink, two } from "./parts";
import "./dispatch-article.css";

export default function DxUpNextPage({ site }: { site: PublicSite }) {
  const { slug } = useParams();
  const book = findUpNext(site, slug);
  useTitle(book ? book.title : "Not on the shelf");
  if (!book) return <NotFound kind="book" />;

  const authors = byline(book.authors);
  const added = formatDate(book.added_at, "month");
  const total = site.up_next.length;
  const { prev, next } = neighbours(site.up_next, book.slug);

  return (
    <article className="dxa dxa-next" aria-labelledby="dxa-title">
      <header className="dxa-next__band">
        <div className="dx-wrap">
          <Crumb to="/up-next" label="Up next" owner={{ kind: "up-next", slug: book.slug }} />
          <div className="dxa-next__grid">
            <div className="dxa-next__text">
              <p className="dxa-next__rank">
                <span className="dxa-next__n" aria-hidden="true">
                  {two(book.rank)}
                </span>
                <span className="dxa-next__of">
                  <span className="dx-sr">On deck, number {book.rank} of {total}</span>
                  <span aria-hidden="true">
                    No. {two(book.rank)} in the stack
                    <span className="dxa-next__total">of {total}</span>
                  </span>
                </span>
              </p>
              <h1 id="dxa-title" className="dxa-title dxa-next__title">
                {book.title}
              </h1>
              {book.subtitle && <p className="dxa-dek dxa-next__dek">{book.subtitle}</p>}
              {authors && <p className="dxa-by dxa-next__by">by {authors}</p>}
              {added && <p className="dxa-next__since">On the list since {added}</p>}
            </div>
            <div className="dxa-next__cover">
              <HeroPlate book={book} />
            </div>
          </div>
        </div>
      </header>

      <div className="dx-wrap">
        <div className="dxa-next__body">
          <p className="dxa-next__state">Not read yet. It moves to the shelf once it is finished.</p>
          <FiledUnder topics={book.topics} link={false} />
          <AboutBook text={book.description} note="A plain summary of what the book covers." />
          <p className="dxa-next__all">
            <ArrowLink to="/up-next">The whole stack, and why each one</ArrowLink>
          </p>
        </div>
        <Pager
          label="More from the reading list"
          prev={prev ? { to: `/up-next/${prev.slug}`, book: prev, dir: `No. ${two(prev.rank)}` } : null}
          next={next ? { to: `/up-next/${next.slug}`, book: next, dir: `No. ${two(next.rank)}` } : null}
        />
      </div>
    </article>
  );
}
