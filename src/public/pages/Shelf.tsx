import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { BookTile } from "../components/BookTile";
import { BookRow } from "../components/Editorial";
import { filterBooks, groupByYear, hasWrittenReview, isBookArrival, isFiltered, NO_FILTER, parseShelfFilter, pluralise, shelfFilterQuery, splitFeatured, topicsInUse, type ShelfFilter } from "../lib/books";
import { useSiteState, useTitle } from "../site";
import { BookTable } from "../table/BookTable";
import type { Arrangement } from "../table/layout";
import type { PublicSite } from "../types";

const RATING_STEPS = [9, 8] as const;
const TOPIC_TONES = ["sage", "sky", "clay"] as const;

function tone(topic: string): string {
  let n = 0;
  for (let i = 0; i < topic.length; i++) n = (n + topic.charCodeAt(i)) % 997;
  return TOPIC_TONES[n % TOPIC_TONES.length];
}

/** What the address asks the table to show. A search, a rating or "reviewed only" needs the list. */
export function wantsList(params: URLSearchParams): boolean {
  return params.get("view") === "list" || Boolean(params.get("q")?.trim()) || params.has("rating") || params.get("reviewed") === "1";
}

export function readArrangement(params: URLSearchParams): Arrangement {
  const topic = params.get("topic")?.trim() || null;
  if (topic || params.get("by") === "topics") return { by: "topics", topic };
  const year = params.get("year");
  if (year || params.get("by") === "years") return { by: "years", year: year === "earlier" ? "Earlier" : year === "now" ? "Reading now" : year };
  return { by: "all" };
}

export function arrangementQuery(how: Arrangement): string {
  if (how.by === "all") return "";
  if (how.by === "topics") return how.topic ? new URLSearchParams({ topic: how.topic }).toString() : "by=topics";
  return how.year ? new URLSearchParams({ year: how.year === "Earlier" ? "earlier" : how.year === "Reading now" ? "now" : how.year }).toString() : "by=years";
}

/** /books: every book on one big table, or the same books as a list that can be searched. */
export default function Shelf({ site }: { site: PublicSite }) {
  const [params, setParams] = useSearchParams();
  useTitle("Books");
  const list = wantsList(params) || site.finished.length + site.reading_now.length === 0;
  const how = useMemo(() => readArrangement(params), [params]);
  const go = (query: string) => setParams(new URLSearchParams(query), { replace: true, preventScrollReset: true });
  if (list) return <ShelfList site={site} onTable={() => go("")} />;
  return (
    <div className="bt">
      <h1 className="nn-sr">Books</h1>
      <div className="bt-bar">
        <button type="button" className="bt-tab bt-tolist" onClick={() => go("view=list")}>
          Search
        </button>
      </div>
      <BookTable site={site} how={how} onArrange={(next) => go(arrangementQuery(next))} />
    </div>
  );
}

function ShelfList({ site, onTable }: { site: PublicSite; onTable: () => void }) {
  const { now } = useSiteState();
  const [params, setParams] = useSearchParams();

  const filter = useMemo(() => parseShelfFilter(params), [params]);
  const topics = useMemo(() => topicsInUse(site.finished), [site]);
  const years = useMemo(() => groupByYear(site.finished).map((g) => ({ year: g.year, count: g.books.length })), [site]);
  const anyReviewed = useMemo(() => site.finished.some(hasWrittenReview), [site]);
  const ratingSteps = useMemo(() => RATING_STEPS.filter((r) => site.finished.some((b) => b.rating !== null && b.rating >= r)), [site]);
  const shown = useMemo(() => filterBooks(site.finished, filter), [site, filter]);
  const groups = useMemo(() => groupByYear(shown), [shown]);

  // The list stays the list, whatever the filter.
  const queryFor = (next: ShelfFilter) => {
    const p = new URLSearchParams(shelfFilterQuery(next).slice(1));
    p.set("view", "list");
    return p;
  };
  const apply = (next: ShelfFilter) => setParams(queryFor(next), { replace: true, preventScrollReset: true });
  const total = site.finished.length;
  const filtered = isFiltered(filter);
  // The raw value keeps a trailing space while typing; the parsed filter is trimmed.
  const typed = params.get("q") ?? "";

  return (
    <div className="nn-wrap nn-shelf">
      <header className="nn-pagehead">
        <h1 className="nn-h1">Books</h1>
        <p className="nn-pagehead__lede">
          {total > 0 ? `${pluralise(total, "book")} finished${site.stats.first_year ? ` since ${site.stats.first_year}` : ""}, newest first. Pick a topic to find something to read.` : "Nothing finished yet. The first book will appear here."}
        </p>
        {total > 0 && (
          <button type="button" className="nn-btn ft-totable" onClick={onTable}>
            Back to the big table
          </button>
        )}
      </header>

      {total > 0 && (
        <section className="nn-finder" aria-label="Find a book">
          <div className="nn-finder__search">
            <label className="nn-sr" htmlFor="nn-shelf-q">
              Search by title, author or topic
            </label>
            <svg className="nn-finder__glass" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
              <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M13 13l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <input
              id="nn-shelf-q"
              className="nn-finder__input"
              type="search"
              inputMode="search"
              autoComplete="off"
              maxLength={80}
              placeholder="Search by title, author or topic"
              value={typed}
              onChange={(e) => {
                const p = queryFor({ ...filter, q: "" });
                if (e.target.value.trim()) p.set("q", e.target.value.slice(0, 80));
                setParams(p, { replace: true, preventScrollReset: true });
              }}
            />
          </div>

          {topics.length > 0 && (
            <div className="nn-finder__row" role="group" aria-label="Topic">
              <span className="nn-finder__label" aria-hidden="true">
                Topic
              </span>
              <div className="nn-chips nn-chips--topics">
                <button type="button" className="nn-chip" aria-pressed={!filter.topic} onClick={() => apply({ ...filter, topic: null })}>
                  All
                </button>
                {topics.map((t) => (
                  <button key={t.topic} type="button" className={`nn-chip nn-chip--topic nn-chip--${tone(t.topic)}`} aria-pressed={filter.topic === t.topic} onClick={() => apply({ ...filter, topic: filter.topic === t.topic ? null : t.topic })}>
                    <span className="nn-chip__dot" aria-hidden="true" />
                    {t.topic}
                    <span className="nn-chip__count" aria-hidden="true">
                      {t.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {years.length > 1 && (
            <div className="nn-finder__row" role="group" aria-label="Year finished">
              <span className="nn-finder__label" aria-hidden="true">
                Year
              </span>
              <div className="nn-chips">
                <button type="button" className="nn-chip nn-chip--plain" aria-pressed={filter.year === null} onClick={() => apply({ ...filter, year: null })}>
                  Any
                </button>
                {years.map((y) => {
                  const value = y.year ?? ("earlier" as const);
                  return (
                    <button key={value} type="button" className="nn-chip nn-chip--plain" aria-pressed={filter.year === value} onClick={() => apply({ ...filter, year: filter.year === value ? null : value })}>
                      {y.year ?? "Earlier"}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(ratingSteps.length > 0 || anyReviewed) && (
            <div className="nn-finder__row nn-finder__row--split">
              {ratingSteps.length > 0 && (
                <div className="nn-finder__group" role="group" aria-label="Rating">
                  <span className="nn-finder__label" aria-hidden="true">
                    Rating
                  </span>
                  <div className="nn-chips">
                    <button type="button" className="nn-chip nn-chip--plain" aria-pressed={filter.minRating === null} onClick={() => apply({ ...filter, minRating: null })}>
                      Any
                    </button>
                    {ratingSteps.map((r) => (
                      <button key={r} type="button" className="nn-chip nn-chip--plain" aria-pressed={filter.minRating === r} aria-label={`Rated ${r} or higher`} onClick={() => apply({ ...filter, minRating: filter.minRating === r ? null : r })}>
                        {r}+
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {anyReviewed && (
                <label className="nn-switch">
                  <input type="checkbox" checked={filter.reviewedOnly} onChange={(e) => apply({ ...filter, reviewedOnly: e.target.checked })} />
                  <span className="nn-switch__track" aria-hidden="true" />
                  <span className="nn-switch__label">Reviewed only</span>
                </label>
              )}
            </div>
          )}
        </section>
      )}

      <p className="nn-shelf__status" role="status" aria-live="polite">
        {filtered ? (
          <>
            {shown.length === total ? `All ${total} books match.` : `${pluralise(shown.length, "book")} of ${total}.`}{" "}
            <button type="button" className="nn-linkbtn" onClick={() => apply(NO_FILTER)}>
              Clear filters
            </button>
          </>
        ) : (
          ""
        )}
      </p>

      {total > 0 && shown.length === 0 && (
        <div className="nn-state nn-state--inline">
          <h2 className="nn-state__title">Nothing on the shelf matches that.</h2>
          <p className="nn-state__text">Try a different topic, another year or a looser rating.</p>
          <button type="button" className="nn-btn nn-btn--quiet" onClick={() => apply(NO_FILTER)}>
            Clear filters
          </button>
        </div>
      )}

      {groups.map((g) => {
        const { featured, quiet } = splitFeatured(g.books);
        const id = `nn-year-${g.year ?? "undated"}`;
        return (
          <section key={g.year ?? "undated"} className="nn-year" aria-labelledby={id}>
            <div className="nn-year__head">
              <h2 id={id} className="nn-year__title" data-depth="">
                {g.year ?? "Earlier"}
              </h2>
              <span className="nn-year__count">
                {pluralise(g.books.length, "book")}
                {g.year === null ? ", finish date not recorded" : ""}
              </span>
            </div>
            {featured.length > 0 && (
              <ul className="nn-grid nn-grid--featured">
                {featured.map((b) => (
                  <BookTile key={b.slug} book={b} detail flag isNew={isBookArrival(b, now)} />
                ))}
              </ul>
            )}
            {quiet.length > 0 && (
              <ul className={`nn-rows nn-rows--two${featured.length ? " nn-rows--after" : ""}`}>
                {quiet.map((b) => (
                  <BookRow key={b.slug} book={b} showTopics arrival={isBookArrival(b, now)} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
