import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { BookTile } from "../components/BookTile";
import { filterBooks, groupByYear, hasReview, isFiltered, isNew, NO_FILTER, parseShelfFilter, pluralise, shelfFilterQuery, topicsInUse, type ShelfFilter } from "../lib/books";
import { useSiteState, useTitle } from "../site";
import type { PublicSite } from "../types";

const RATING_STEPS = [9, 8, 7] as const;

export default function Shelf({ site }: { site: PublicSite }) {
  const { since, now } = useSiteState();
  const [params, setParams] = useSearchParams();
  useTitle("Books");

  const filter = useMemo(() => parseShelfFilter(params), [params]);
  const topics = useMemo(() => topicsInUse(site.finished), [site]);
  const anyRated = useMemo(() => site.finished.some((b) => b.rating !== null), [site]);
  const anyReviewed = useMemo(() => site.finished.some(hasReview), [site]);
  const ratingSteps = useMemo(() => RATING_STEPS.filter((r) => site.finished.some((b) => b.rating !== null && b.rating >= r)), [site]);
  const shown = useMemo(() => filterBooks(site.finished, filter), [site, filter]);
  const groups = useMemo(() => groupByYear(shown), [shown]);

  const apply = (next: ShelfFilter) => setParams(new URLSearchParams(shelfFilterQuery(next).slice(1)), { replace: true, preventScrollReset: true });
  const total = site.finished.length;
  const filtered = isFiltered(filter);
  const showFilters = topics.length > 0 || anyRated || anyReviewed;

  return (
    <div className="nn-wrap nn-shelf">
      <header className="nn-pagehead">
        <p className="nn-eyebrow">The shelf</p>
        <h1 className="nn-h1">Books</h1>
        <p className="nn-pagehead__lede">
          {total > 0 ? `${pluralise(total, "book")} finished${site.stats.first_year ? ` since ${site.stats.first_year}` : ""}, newest first.` : "Nothing finished yet. The first book will appear here."}
        </p>
      </header>

      {total > 0 && showFilters && (
        <section className="nn-filters" aria-label="Filter the shelf">
          {topics.length > 0 && (
            <div className="nn-filters__row" role="group" aria-label="Topic">
              <span className="nn-filters__label" aria-hidden="true">
                Topic
              </span>
              <div className="nn-chips">
                <button type="button" className="nn-chip" aria-pressed={!filter.topic} onClick={() => apply({ ...filter, topic: null })}>
                  All
                </button>
                {topics.map((t) => (
                  <button key={t.topic} type="button" className="nn-chip" aria-pressed={filter.topic === t.topic} onClick={() => apply({ ...filter, topic: filter.topic === t.topic ? null : t.topic })}>
                    {t.topic}
                    <span className="nn-chip__count" aria-hidden="true">
                      {t.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {(ratingSteps.length > 0 || anyReviewed) && (
            <div className="nn-filters__row nn-filters__row--split">
              {ratingSteps.length > 0 && (
                <div className="nn-filters__group" role="group" aria-label="Rating">
                  <span className="nn-filters__label" aria-hidden="true">
                    Rating
                  </span>
                  <div className="nn-chips">
                    <button type="button" className="nn-chip" aria-pressed={filter.minRating === null} onClick={() => apply({ ...filter, minRating: null })}>
                      Any
                    </button>
                    {ratingSteps.map((r) => (
                      <button key={r} type="button" className="nn-chip" aria-pressed={filter.minRating === r} aria-label={`Rated ${r} or higher`} onClick={() => apply({ ...filter, minRating: filter.minRating === r ? null : r })}>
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

      <p className="nn-sr" role="status" aria-live="polite">
        {filtered ? `${pluralise(shown.length, "book")} shown` : ""}
      </p>

      {total > 0 && shown.length === 0 && (
        <div className="nn-state nn-state--inline">
          <h2 className="nn-state__title">Nothing on the shelf matches that.</h2>
          <p className="nn-state__text">Try a different topic or loosen the rating.</p>
          <button type="button" className="nn-btn nn-btn--quiet" onClick={() => apply(NO_FILTER)}>
            Clear filters
          </button>
        </div>
      )}

      {groups.map((g) => (
        <section key={g.year ?? "undated"} className="nn-year" aria-labelledby={`nn-year-${g.year ?? "undated"}`}>
          <div className="nn-year__head">
            <h2 id={`nn-year-${g.year ?? "undated"}`} className="nn-year__title">
              {g.year ?? "Earlier"}
            </h2>
            <span className="nn-year__count">
              {pluralise(g.books.length, "book")}
              {g.year === null ? ", finish date not recorded" : ""}
            </span>
          </div>
          <ul className="nn-grid nn-grid--shelf">
            {g.books.map((b) => (
              <BookTile key={b.slug} book={b} isNew={isNew(b.news_at, since, now)} />
            ))}
          </ul>
        </section>
      ))}

      {filtered && shown.length > 0 && (
        <p className="nn-shelf__foot">
          Showing {shown.length} of {total}.{" "}
          <button type="button" className="nn-linkbtn" onClick={() => apply(NO_FILTER)}>
            Clear filters
          </button>
        </p>
      )}
    </div>
  );
}
