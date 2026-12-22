import { Arrow } from "../components/Bits";
import { Cover } from "../components/Cover";
import { TLink } from "../components/TLink";
import { byline, clip, isArrival } from "../lib/books";
import { useSiteState, useTitle } from "../site";
import type { PublicSite } from "../types";

/** /up-next: the whole reading queue, in order, with the numbers as large as the books. */
export default function UpNextList({ site }: { site: PublicSite }) {
  const { now } = useSiteState();
  useTitle("Up next");
  const books = site.up_next;
  const count = books.length;
  return (
    <div className="ft-queue ft-wood">
      <h1 className="nn-h1">{count === 10 ? "The next ten" : "Up next"}</h1>
      <p className="ft-queue__lede">
        {count > 0 ? `${count === 1 ? "One book" : `${count} books`} waiting, in the order they are planned to be read.` : "Nothing is queued up right now. The next books to be read will appear here."}
      </p>
      {count > 0 && (
        <ol>
          {books.map((b, i) => {
            const authors = byline(b.authors);
            const flag = i === 0 ? "Next in line" : isArrival(b.added_at, now, 14) ? "New on the list" : null;
            return (
              <li key={b.slug} className="ft-queue__item">
                <TLink to={`/up-next/${b.slug}`} morph>
                  <span className="ft-queue__num" aria-hidden="true">
                    {b.rank}
                  </span>
                  <Cover book={b} decorative eager={i < 4} tilt={false} />
                  <span>
                    {flag && <span className="ft-queue__flag">{flag}</span>}
                    <b>
                      <span className="nn-sr">Number {b.rank}: </span>
                      {b.title}
                    </b>
                    {authors && <span className="ft-queue__by">{authors}</span>}
                    {b.description && <span className="ft-queue__about">{clip(b.description, i === 0 ? 260 : 170)}</span>}
                  </span>
                </TLink>
              </li>
            );
          })}
        </ol>
      )}
      <p className="ft-queue__foot">
        <TLink to="/books" className="nn-more">
          Books already finished
          <Arrow />
        </TLink>
      </p>
    </div>
  );
}
