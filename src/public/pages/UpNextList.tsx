import type { CSSProperties } from "react";
import { Arrow } from "../components/Bits";
import { Cover } from "../components/Cover";
import { AboutBlurb } from "../components/Editorial";
import { TLink } from "../components/TLink";
import { byline, isArrival } from "../lib/books";
import { useSiteState, useTitle } from "../site";
import type { PublicSite } from "../types";

/** /up-next: the whole reading queue, in order. The first book is set larger; the rest run as a numbered list. */
export default function UpNextList({ site }: { site: PublicSite }) {
  const { now } = useSiteState();
  useTitle("Up next");
  const books = site.up_next;
  const count = books.length;
  return (
    <div className="nn-wrap nn-queue">
      <header className="nn-pagehead">
        <p className="nn-eyebrow">The reading list</p>
        <h1 className="nn-h1">{count === 10 ? "The next ten" : "Up next"}</h1>
        <p className="nn-pagehead__lede">
          {count > 0 ? `${count === 1 ? "One book" : `${count} books`} waiting, in the order they are planned to be read.` : "Nothing is queued up right now. The next books to be read will appear here."}
        </p>
      </header>
      {count > 0 && (
        <ol className="nn-queue__list">
          {books.map((b, i) => {
            const authors = byline(b.authors);
            const fresh = isArrival(b.added_at, now);
            return (
              <li key={b.slug} className={`nn-queue__item${i === 0 ? " nn-queue__item--first" : ""}${fresh ? " is-arrival" : ""}`} style={{ "--i": Math.min(i, 12) } as CSSProperties}>
                <TLink to={`/up-next/${b.slug}`} morph className="nn-queue__link">
                  <span className="nn-queue__rank" aria-hidden="true">
                    {b.rank}
                  </span>
                  <span className="nn-queue__cover">
                    <Cover book={b} decorative eager={i < 4} />
                  </span>
                  <span className="nn-queue__text">
                    <span className="nn-queue__flags">
                      {i === 0 && <span className="nn-flag nn-flag--reading">Next in line</span>}
                      {fresh && <span className="nn-flag nn-flag--new">New on the list</span>}
                    </span>
                    <span className="nn-queue__title">
                      <span className="nn-sr">Number {b.rank}: </span>
                      {b.title}
                    </span>
                    {b.subtitle && <span className="nn-queue__subtitle">{b.subtitle}</span>}
                    {authors && <span className="nn-queue__author">{authors}</span>}
                    {b.topics.length > 0 && <span className="nn-queue__topics">{b.topics.slice(0, 4).join(" · ")}</span>}
                    <AboutBlurb text={b.description} max={i === 0 ? 320 : 170} className="nn-queue__about" />
                  </span>
                  <Arrow />
                </TLink>
              </li>
            );
          })}
        </ol>
      )}
      <p className="nn-queue__foot">
        <TLink to="/books" className="nn-more">
          Books already finished
          <Arrow />
        </TLink>
      </p>
    </div>
  );
}
