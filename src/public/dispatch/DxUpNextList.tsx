// /up-next as "The stack": a block of cobalt with the pile itself drawn as spines, then the books
// as a numbered list in the Five Books manner: a huge numeral, the cover, the title and why it is
// worth reading, in the order they are planned to be read.
import type { CSSProperties } from "react";
import { TLink } from "../components/TLink";
import { byline, clip, isArrival } from "../lib/books";
import { hashString } from "../lib/color";
import { useSiteState, useTitle } from "../site";
import type { PublicSite, PublicUpNext } from "../types";
import { ArrowLink, Kicker, Plate, two } from "./parts";
import "./dispatch-index.css";

// A fixed run of colours down the pile, so every pile has a fair mix.
const SPINE_TONES = ["ink", "paper", "hi", "ink", "line", "paper", "ink", "hi", "paper", "line"] as const;

export default function DxUpNextList({ site }: { site: PublicSite }) {
  const { now } = useSiteState();
  useTitle("Up next");
  const books = site.up_next;
  const count = books.length;
  return (
    <div className="dx-five-page">
      <header className="dx-five-head">
        <div className="dx-wrap dx-five-head__in">
          <div className="dx-five-head__text">
            <Kicker className="dx-kicker--hi">Up next</Kicker>
            <h1 className="dx-five-head__title">The stack</h1>
            <p className="dx-five-head__dek">
              {count > 0
                ? `The next ${count === 1 ? "book" : `${count} books`}, in the order I plan to read them, and what each one is about.`
                : "Nothing is queued up right now. The next books to be read will appear here."}
            </p>
          </div>
          {count > 0 && <Spines books={books} />}
        </div>
      </header>

      {count > 0 && (
        <div className="dx-wrap">
          <ol className="dx-five">
            {books.map((b, i) => {
              const authors = byline(b.authors);
              const fresh = isArrival(b.added_at, now);
              return (
                <li key={b.slug} className={`dx-five__item${i === 0 ? " dx-five__item--first" : ""}`}>
                  <TLink to={`/up-next/${b.slug}`} morph className="dx-five__link">
                    <span className="dx-five__n" aria-hidden="true">
                      {two(b.rank)}
                    </span>
                    <span className="dx-five__cover">
                      <Plate book={b} eager={i < 2} />
                    </span>
                    <span className="dx-five__text">
                      {(i === 0 || fresh) && (
                        <span className="dx-five__flags">
                          {i === 0 && <span className="dx-kicker dx-kicker--hi">Next in line</span>}
                          {fresh && <span className="dx-five__new">New on the list</span>}
                        </span>
                      )}
                      <span className="dx-five__title">
                        <span className="dx-sr">Number {b.rank}: </span>
                        {b.title}
                      </span>
                      {b.subtitle && <span className="dx-five__sub">{b.subtitle}</span>}
                      {authors && <span className="dx-five__by">by {authors}</span>}
                      {b.description && <span className="dx-five__about">{clip(b.description, i === 0 ? 340 : 210)}</span>}
                      {b.topics.length > 0 && <span className="dx-five__topics">{b.topics.slice(0, 4).join(" · ")}</span>}
                    </span>
                  </TLink>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <p className="dx-wrap dx-five__foot">
        <ArrowLink to="/books">The books already finished</ArrowLink>
      </p>
    </div>
  );
}

/**
 * The pile itself, drawn as spines: the next book on top. Each spine's width, nudge, tilt and
 * thickness come from its slug, so the pile looks hand-stacked but never changes between visits.
 * Decoration only: the list below carries every title and link.
 */
function Spines({ books }: { books: PublicUpNext[] }) {
  return (
    <div className="dx-spines" aria-hidden="true">
      {books.slice(0, 10).map((b, i) => {
        const n = hashString(b.slug);
        const width = 72 + (n % 24); // 72–95% of the pile's width
        const shift = ((n >>> 5) % 100) / 100; // where the spine sits in the space left over
        const tilt = (((n >>> 11) % 7) - 3) * 0.3; // −0.9° to 0.9°
        const height = 34 + ((n >>> 15) % 4) * 5; // 34–49px: thin books and thick ones (a little less on a phone)
        const style = { width: `${width}%`, marginLeft: `${(100 - width) * shift}%`, "--h": height, transform: `rotate(${tilt}deg)` } as CSSProperties;
        return (
          <span key={b.slug} className={`dx-spine dx-spine--${SPINE_TONES[i % SPINE_TONES.length]}`} style={style}>
            <span className="dx-spine__n">{two(b.rank)}</span>
            <span className="dx-spine__t">{b.title}</span>
            <span className="dx-spine__a">{b.authors[0]?.split(" ").slice(-1)[0] ?? ""}</span>
          </span>
        );
      })}
    </div>
  );
}
